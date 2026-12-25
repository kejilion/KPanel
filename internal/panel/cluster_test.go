package panel

import (
	"context"
	"crypto/ed25519"
	"crypto/rand"
	"encoding/base64"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"

	"github.com/kejilion/kejilion-panel/internal/cluster"
	"github.com/kejilion/kejilion-panel/internal/contract"
)

func TestClusterHostsRequireSessionAndIncludeLocalHost(t *testing.T) {
	server, tokenPath := newTestServer(t)

	unauthenticated := performRequest(
		server, http.MethodGet, "/api/v1/cluster/hosts", nil, nil,
	)
	if unauthenticated.Code != http.StatusUnauthorized {
		t.Fatalf(
			"unauthenticated cluster hosts status = %d, want %d; body=%s",
			unauthenticated.Code, http.StatusUnauthorized, unauthenticated.Body.String(),
		)
	}

	sessionCookie, csrfCookie := bootstrapCookies(t, server, tokenPath)
	response := authenticatedRequest(
		server, http.MethodGet, "/api/v1/cluster/hosts", nil,
		sessionCookie, csrfCookie, nil,
	)
	if response.Code != http.StatusOK {
		t.Fatalf("cluster hosts status = %d, want %d; body=%s", response.Code, http.StatusOK, response.Body.String())
	}
	var inventory cluster.HostList
	if err := json.Unmarshal(response.Body.Bytes(), &inventory); err != nil {
		t.Fatalf("decode cluster hosts: %v", err)
	}
	if inventory.Total != 1 || inventory.RemoteTotal != 0 || len(inventory.Items) != 1 {
		t.Fatalf("unexpected local-only inventory: %#v", inventory)
	}
	local := inventory.Items[0]
	if local.ID != cluster.LocalHostID || !local.IsLocal {
		t.Fatalf("local host marker missing: %#v", local)
	}
	if local.Origin != "" {
		t.Fatalf("local host unexpectedly exposes a remote origin: %#v", local)
	}

	detail := authenticatedRequest(
		server, http.MethodGet, "/api/v1/cluster/hosts/local", nil,
		sessionCookie, csrfCookie, nil,
	)
	if detail.Code != http.StatusOK {
		t.Fatalf("local host detail status = %d, want %d; body=%s", detail.Code, http.StatusOK, detail.Body.String())
	}
	var localDetail cluster.Host
	if err := json.Unmarshal(detail.Body.Bytes(), &localDetail); err != nil {
		t.Fatalf("decode local host detail: %v", err)
	}
	if localDetail.ID != cluster.LocalHostID || !localDetail.IsLocal {
		t.Fatalf("local host detail marker missing: %#v", localDetail)
	}
}

func TestClusterMutationsRequireOriginAndCSRF(t *testing.T) {
	server, tokenPath := newTestServer(t)
	sessionCookie, csrfCookie := bootstrapCookies(t, server, tokenPath)

	missingOrigin := authenticatedRequest(
		server, http.MethodPost, "/api/v1/cluster/pairing-codes", nil,
		sessionCookie, csrfCookie, map[string]string{
			"X-CSRF-Token": csrfCookie.Value,
		},
	)
	if missingOrigin.Code != http.StatusForbidden ||
		!strings.Contains(missingOrigin.Body.String(), "origin_validation_failed") {
		t.Fatalf("missing Origin returned %d %s", missingOrigin.Code, missingOrigin.Body.String())
	}

	missingCSRF := authenticatedRequest(
		server, http.MethodPost, "/api/v1/cluster/pairing-codes", nil,
		sessionCookie, csrfCookie, map[string]string{
			"Origin": "http://panel.test",
		},
	)
	if missingCSRF.Code != http.StatusForbidden ||
		!strings.Contains(missingCSRF.Body.String(), "csrf_validation_failed") {
		t.Fatalf("missing CSRF returned %d %s", missingCSRF.Code, missingCSRF.Body.String())
	}
}

func TestClusterHostAuditOriginOmitsInvalidCredentials(t *testing.T) {
	for _, test := range []struct {
		name string
		raw  string
		want string
	}{
		{name: "credential-bearing origin", raw: "https://admin:cluster-secret@panel.example", want: "[invalid origin omitted]"},
		{name: "query-bearing origin", raw: "https://panel.example/?token=cluster-secret", want: "[invalid origin omitted]"},
		{name: "valid origin", raw: "https://panel.example", want: "https://panel.example"},
	} {
		t.Run(test.name, func(t *testing.T) {
			got := clusterHostAuditOrigin(test.raw)
			if got != test.want || strings.Contains(got, "cluster-secret") {
				t.Fatalf("clusterHostAuditOrigin(%q) = %q, want %q", test.raw, got, test.want)
			}
		})
	}
}

func TestClusterMutualFilesRejectsChunkedRequestBody(t *testing.T) {
	server, tokenPath := newTestServer(t)
	sessionCookie, csrfCookie := bootstrapCookies(t, server, tokenPath)
	request := httptest.NewRequest(
		http.MethodPost,
		"http://panel.test/api/v1/cluster/hosts/missing/mutual-files",
		strings.NewReader(`{}`),
	)
	request.ContentLength = -1
	request.TransferEncoding = []string{"chunked"}
	request.Header.Set("Origin", "http://panel.test")
	request.Header.Set("X-CSRF-Token", csrfCookie.Value)
	request.AddCookie(sessionCookie)
	request.AddCookie(csrfCookie)
	response := httptest.NewRecorder()
	server.ServeHTTP(response, request)
	if response.Code != http.StatusBadRequest ||
		!strings.Contains(response.Body.String(), "request_body_not_allowed") {
		t.Fatalf("chunked mutual-files body returned %d %s", response.Code, response.Body.String())
	}
}

func TestClusterLocalHostCanBeRenamed(t *testing.T) {
	server, tokenPath := newTestServer(t)
	sessionCookie, csrfCookie := bootstrapCookies(t, server, tokenPath)

	list := authenticatedRequest(
		server, http.MethodGet, "/api/v1/cluster/hosts", nil,
		sessionCookie, csrfCookie, nil,
	)
	if list.Code != http.StatusOK {
		t.Fatalf("cluster hosts status = %d; body=%s", list.Code, list.Body.String())
	}
	var inventory cluster.HostList
	if err := json.Unmarshal(list.Body.Bytes(), &inventory); err != nil {
		t.Fatal(err)
	}
	body, err := json.Marshal(cluster.UpdateHostInput{
		Name: "控制中心", ExpectedResourceVersion: inventory.Items[0].ResourceVersion,
	})
	if err != nil {
		t.Fatal(err)
	}
	response := authenticatedRequest(
		server, http.MethodPatch, "/api/v1/cluster/hosts/local", body,
		sessionCookie, csrfCookie, map[string]string{
			"Content-Type": "application/json",
			"Origin":       "http://panel.test",
			"X-CSRF-Token": csrfCookie.Value,
		},
	)
	if response.Code != http.StatusOK {
		t.Fatalf("local rename returned %d %s", response.Code, response.Body.String())
	}
	var renamed cluster.Host
	if err := json.Unmarshal(response.Body.Bytes(), &renamed); err != nil {
		t.Fatal(err)
	}
	if !renamed.IsLocal || renamed.Name != "控制中心" {
		t.Fatalf("unexpected renamed local host: %#v", renamed)
	}
}

func TestClusterLocalHostCannotBeDeleted(t *testing.T) {
	server, tokenPath := newTestServer(t)
	sessionCookie, csrfCookie := bootstrapCookies(t, server, tokenPath)

	list := authenticatedRequest(
		server, http.MethodGet, "/api/v1/cluster/hosts", nil,
		sessionCookie, csrfCookie, nil,
	)
	if list.Code != http.StatusOK {
		t.Fatalf("cluster hosts status = %d; body=%s", list.Code, list.Body.String())
	}
	var inventory cluster.HostList
	if err := json.Unmarshal(list.Body.Bytes(), &inventory); err != nil {
		t.Fatal(err)
	}
	if len(inventory.Items) == 0 {
		t.Fatal("local host is missing")
	}
	body, err := json.Marshal(cluster.DeleteHostInput{
		ExpectedResourceVersion: inventory.Items[0].ResourceVersion,
	})
	if err != nil {
		t.Fatal(err)
	}
	response := authenticatedRequest(
		server, http.MethodDelete, "/api/v1/cluster/hosts/local", body,
		sessionCookie, csrfCookie, map[string]string{
			"Content-Type": "application/json",
			"Origin":       "http://panel.test",
			"X-CSRF-Token": csrfCookie.Value,
		},
	)
	if response.Code != http.StatusConflict ||
		!strings.Contains(response.Body.String(), `"cluster_local_host"`) {
		t.Fatalf("local delete returned %d %s", response.Code, response.Body.String())
	}
}

func TestClusterPairingCodeSecretIsNotAudited(t *testing.T) {
	server, tokenPath := newTestServer(t)
	sessionCookie, csrfCookie := bootstrapCookies(t, server, tokenPath)

	response := authenticatedRequest(
		server, http.MethodPost, "/api/v1/cluster/pairing-codes/v2", nil,
		sessionCookie, csrfCookie, map[string]string{
			"Origin":       "http://panel.test",
			"X-CSRF-Token": csrfCookie.Value,
		},
	)
	if response.Code != http.StatusCreated {
		t.Fatalf("pairing code status = %d, want %d; body=%s", response.Code, http.StatusCreated, response.Body.String())
	}
	var code cluster.PairingCode
	if err := json.Unmarshal(response.Body.Bytes(), &code); err != nil {
		t.Fatalf("decode pairing code: %v", err)
	}
	if code.Code == "" {
		t.Fatal("pairing code response is empty")
	}
	if !strings.HasPrefix(code.Code, "kp2.") {
		t.Fatalf("pairing code does not use the encrypted v2 protocol: %q", code.Code)
	}

	events, _, _ := server.store.ListAudit(200, "")
	serialized, err := json.Marshal(events)
	if err != nil {
		t.Fatalf("marshal audit events: %v", err)
	}
	if strings.Contains(string(serialized), code.Code) {
		t.Fatalf("pairing code leaked into audit events: %s", serialized)
	}
	intent, success := false, false
	for _, event := range events {
		if event.Action != "cluster.pairing-code.create" {
			continue
		}
		if event.Change != nil {
			t.Fatalf("pairing code audit contains change data: %#v", event)
		}
		intent = intent || event.Result == "intent"
		success = success || event.Result == "success"
	}
	if !intent || !success {
		t.Fatalf("pairing code audit intent/success missing: %#v", events)
	}
}

func TestLightNodeEnrollmentUsesAuthenticatedIntentAndPublicOneUseExchange(t *testing.T) {
	server, tokenPath := newTestServerWithPublicURL(t, "https://panel.test")
	sessionCookie, csrfCookie := bootstrapCookiesForOrigin(t, server, tokenPath, "https://panel.test")

	created := authenticatedRequest(
		server, http.MethodPost, "/api/v1/cluster/light-enrollments", nil,
		sessionCookie, csrfCookie, map[string]string{
			"Origin": "https://panel.test", "X-CSRF-Token": csrfCookie.Value,
		},
	)
	if created.Code != http.StatusCreated {
		t.Fatalf("light enrollment status = %d; body=%s", created.Code, created.Body.String())
	}
	var enrollment cluster.LightEnrollment
	if err := json.Unmarshal(created.Body.Bytes(), &enrollment); err != nil {
		t.Fatal(err)
	}
	fields := strings.Fields(enrollment.Command)
	if len(fields) == 0 || !strings.Contains(enrollment.Command, "kpanel node join 'kpl1.") {
		t.Fatalf("unexpected light enrollment command: %q", enrollment.Command)
	}
	token := strings.Trim(fields[len(fields)-1], "'")
	requestBody, err := json.Marshal(cluster.LightEnrollRequest{Token: token, Name: "edge-1", NodeVersion: "0.40.0"})
	if err != nil {
		t.Fatal(err)
	}
	request := httptest.NewRequest(http.MethodPost, "https://panel.test/api/v3/federation/light/enroll", strings.NewReader(string(requestBody)))
	request.Host = "panel.test"
	request.Header.Set("Content-Type", "application/json")
	response := httptest.NewRecorder()
	server.ServeHTTP(response, request)
	if response.Code != http.StatusCreated {
		t.Fatalf("public light enrollment status = %d; body=%s", response.Code, response.Body.String())
	}
	var enrolled cluster.LightEnrollResponse
	if err := json.Unmarshal(response.Body.Bytes(), &enrolled); err != nil {
		t.Fatal(err)
	}
	if enrollment.ID == "" || enrolled.NodeID != enrollment.ID || enrolled.ReportingKey == "" || enrolled.ReportInterval != 30 {
		t.Fatalf("unexpected light enrollment response: %#v", enrolled)
	}

	replay := httptest.NewRequest(http.MethodPost, "https://panel.test/api/v3/federation/light/enroll", strings.NewReader(string(requestBody)))
	replay.Host = "panel.test"
	replay.Header.Set("Content-Type", "application/json")
	replayResponse := httptest.NewRecorder()
	server.ServeHTTP(replayResponse, replay)
	if replayResponse.Code != http.StatusUnauthorized {
		t.Fatalf("reused enrollment status = %d; body=%s", replayResponse.Code, replayResponse.Body.String())
	}

	inventoryResponse := authenticatedRequest(
		server, http.MethodGet, "/api/v1/cluster/hosts", nil,
		sessionCookie, csrfCookie, nil,
	)
	var inventory cluster.HostList
	if err := json.Unmarshal(inventoryResponse.Body.Bytes(), &inventory); err != nil {
		t.Fatal(err)
	}
	found := false
	for _, host := range inventory.Items {
		if host.ID == enrolled.NodeID && host.Kind == cluster.HostKindLightNode && host.Origin == "" {
			found = true
		}
	}
	if !found {
		t.Fatalf("enrolled light host missing from inventory: %#v", inventory)
	}

	events, _, _ := server.store.ListAudit(200, "")
	serialized, err := json.Marshal(events)
	if err != nil {
		t.Fatal(err)
	}
	for _, secret := range []string{token, enrollment.Command, enrolled.ReportingKey} {
		if strings.Contains(string(serialized), secret) {
			t.Fatalf("light enrollment secret leaked into audit: %s", serialized)
		}
	}
}

func TestLightNodeBatchEnrollmentSupportsOneHundredIdempotentJoinsAndRevocation(t *testing.T) {
	server, tokenPath := newTestServerWithPublicURL(t, "https://panel.test")
	sessionCookie, csrfCookie := bootstrapCookiesForOrigin(t, server, tokenPath, "https://panel.test")
	createBody, err := json.Marshal(cluster.CreateLightBatchEnrollmentInput{
		NamePrefix: "edge", MaxUses: 100, ExpiresInSeconds: 86400,
	})
	if err != nil {
		t.Fatal(err)
	}
	created := authenticatedRequest(
		server, http.MethodPost, "/api/v1/cluster/light-batch-enrollments", createBody,
		sessionCookie, csrfCookie, map[string]string{
			"Content-Type": "application/json", "Origin": "https://panel.test", "X-CSRF-Token": csrfCookie.Value,
		},
	)
	if created.Code != http.StatusCreated {
		t.Fatalf("batch enrollment status = %d; body=%s", created.Code, created.Body.String())
	}
	var enrollment cluster.LightBatchEnrollment
	if err := json.Unmarshal(created.Body.Bytes(), &enrollment); err != nil {
		t.Fatal(err)
	}
	if enrollment.MaxUses != 100 || enrollment.RemainingCount != 100 || !strings.Contains(enrollment.Command, "kpb1.") {
		t.Fatalf("unexpected batch enrollment: %#v", enrollment)
	}
	token := strings.Trim(strings.Fields(enrollment.Command)[len(strings.Fields(enrollment.Command))-1], "'")
	enrollBody, err := json.Marshal(cluster.LightEnrollRequest{
		Token: token, Name: "worker", NodeVersion: "1.18.0", AttemptID: strings.Repeat("a", 32),
	})
	if err != nil {
		t.Fatal(err)
	}
	enroll := func(body []byte) *httptest.ResponseRecorder {
		request := httptest.NewRequest(http.MethodPost, "https://panel.test"+cluster.LightBatchEnrollPath, strings.NewReader(string(body)))
		request.Host = "panel.test"
		request.RemoteAddr = "198.51.100.10:12345"
		request.Header.Set("Content-Type", "application/json")
		response := httptest.NewRecorder()
		server.ServeHTTP(response, request)
		return response
	}
	first := enroll(enrollBody)
	if first.Code != http.StatusCreated {
		t.Fatalf("first batch node status = %d; body=%s", first.Code, first.Body.String())
	}
	var firstNode cluster.LightEnrollResponse
	if err := json.Unmarshal(first.Body.Bytes(), &firstNode); err != nil {
		t.Fatal(err)
	}
	retry := enroll(enrollBody)
	if retry.Code != http.StatusCreated {
		t.Fatalf("batch retry status = %d; body=%s", retry.Code, retry.Body.String())
	}
	var retryNode cluster.LightEnrollResponse
	if err := json.Unmarshal(retry.Body.Bytes(), &retryNode); err != nil || retryNode != firstNode {
		t.Fatalf("batch retry changed node identity: %#v, %v", retryNode, err)
	}

	listed := authenticatedRequest(
		server, http.MethodGet, "/api/v1/cluster/light-batch-enrollments", nil,
		sessionCookie, csrfCookie, nil,
	)
	if listed.Code != http.StatusOK {
		t.Fatalf("batch list status = %d; body=%s", listed.Code, listed.Body.String())
	}
	var list cluster.LightBatchEnrollmentList
	if err := json.Unmarshal(listed.Body.Bytes(), &list); err != nil {
		t.Fatal(err)
	}
	if list.Total != 1 || list.Items[0].UsedCount != 1 || list.Items[0].RemainingCount != 99 || list.Items[0].Command != "" {
		t.Fatalf("unexpected batch list: %#v", list)
	}

	revoked := authenticatedRequest(
		server, http.MethodDelete, "/api/v1/cluster/light-batch-enrollments/"+enrollment.ID, nil,
		sessionCookie, csrfCookie, map[string]string{
			"Origin": "https://panel.test", "X-CSRF-Token": csrfCookie.Value,
		},
	)
	if revoked.Code != http.StatusOK {
		t.Fatalf("batch revoke status = %d; body=%s", revoked.Code, revoked.Body.String())
	}
	newInput := cluster.LightEnrollRequest{
		Token: token, Name: "worker-2", NodeVersion: "1.18.0", AttemptID: strings.Repeat("b", 32),
	}
	newBody, _ := json.Marshal(newInput)
	if response := enroll(newBody); response.Code != http.StatusUnauthorized {
		t.Fatalf("revoked batch accepted a new node: %d %s", response.Code, response.Body.String())
	}

	events, _, _ := server.store.ListAudit(200, "")
	serialized, err := json.Marshal(events)
	if err != nil {
		t.Fatal(err)
	}
	for _, secret := range []string{token, enrollment.Command, firstNode.ReportingKey} {
		if strings.Contains(string(serialized), secret) {
			t.Fatalf("batch enrollment secret leaked into audit: %s", serialized)
		}
	}
}

func TestLightNodeEnrollmentCarriesOptionalDisplayName(t *testing.T) {
	server, tokenPath := newTestServerWithPublicURL(t, "https://panel.test")
	sessionCookie, csrfCookie := bootstrapCookiesForOrigin(t, server, tokenPath, "https://panel.test")
	body, err := json.Marshal(map[string]string{"name": "英国AMR"})
	if err != nil {
		t.Fatal(err)
	}
	created := authenticatedRequest(
		server, http.MethodPost, "/api/v1/cluster/light-enrollments", body,
		sessionCookie, csrfCookie, map[string]string{
			"Content-Type": "application/json",
			"Origin":       "https://panel.test",
			"X-CSRF-Token": csrfCookie.Value,
		},
	)
	if created.Code != http.StatusCreated {
		t.Fatalf("named light enrollment status = %d; body=%s", created.Code, created.Body.String())
	}
	var enrollment cluster.LightEnrollment
	if err := json.Unmarshal(created.Body.Bytes(), &enrollment); err != nil {
		t.Fatal(err)
	}
	if !strings.Contains(enrollment.Command, " --name '英国AMR' 3<<< '") {
		t.Fatalf("optional display name missing from command: %q", enrollment.Command)
	}
}

func TestLightNodeEnrollmentUsesTrustedHTTPSProxyOrigin(t *testing.T) {
	server, tokenPath := newTestServer(t)
	sessionCookie, csrfCookie := bootstrapCookies(t, server, tokenPath)

	request := httptest.NewRequest(http.MethodPost, "/api/v1/cluster/light-enrollments", nil)
	request.Host = "panel.example"
	request.RemoteAddr = "127.0.0.1:12345"
	request.Header.Set("Origin", "https://panel.example")
	request.Header.Set("X-Forwarded-Proto", "https")
	request.Header.Set("X-CSRF-Token", csrfCookie.Value)
	request.AddCookie(sessionCookie)
	request.AddCookie(csrfCookie)
	created := httptest.NewRecorder()
	server.ServeHTTP(created, request)
	if created.Code != http.StatusCreated {
		t.Fatalf("proxied light enrollment status = %d; body=%s", created.Code, created.Body.String())
	}
	var enrollment cluster.LightEnrollment
	if err := json.Unmarshal(created.Body.Bytes(), &enrollment); err != nil {
		t.Fatal(err)
	}
	fields := strings.Fields(enrollment.Command)
	token := strings.Trim(fields[len(fields)-1], "'")
	body, err := json.Marshal(cluster.LightEnrollRequest{Token: token, Name: "edge-proxy", NodeVersion: "0.40.0"})
	if err != nil {
		t.Fatal(err)
	}
	enrollRequest := httptest.NewRequest(http.MethodPost, "/api/v3/federation/light/enroll", strings.NewReader(string(body)))
	enrollRequest.Host = "panel.example"
	enrollRequest.RemoteAddr = "127.0.0.1:23456"
	enrollRequest.Header.Set("Content-Type", "application/json")
	enrollRequest.Header.Set("X-Forwarded-Proto", "https")
	enrolled := httptest.NewRecorder()
	server.ServeHTTP(enrolled, enrollRequest)
	if enrolled.Code != http.StatusCreated {
		t.Fatalf("proxied public light enrollment status = %d; body=%s", enrolled.Code, enrolled.Body.String())
	}
}

func TestLightNodeEnrollmentRejectsUntrustedForwardedHTTPS(t *testing.T) {
	server, tokenPath := newTestServer(t)
	sessionCookie, csrfCookie := bootstrapCookies(t, server, tokenPath)
	request := httptest.NewRequest(http.MethodPost, "/api/v1/cluster/light-enrollments", nil)
	request.Host = "panel.test"
	request.RemoteAddr = "198.51.100.10:12345"
	request.Header.Set("Origin", "http://panel.test")
	request.Header.Set("X-Forwarded-Proto", "https")
	request.Header.Set("X-CSRF-Token", csrfCookie.Value)
	request.AddCookie(sessionCookie)
	request.AddCookie(csrfCookie)
	response := httptest.NewRecorder()
	server.ServeHTTP(response, request)
	if response.Code != http.StatusUnprocessableEntity ||
		!strings.Contains(response.Body.String(), "cluster_light_https_required") {
		t.Fatalf("untrusted forwarded HTTPS returned %d %s", response.Code, response.Body.String())
	}
}

func TestLightNodeStandaloneTerminalEndpointIsNotAccepted(t *testing.T) {
	server, _ := newTestServerWithPublicURL(t, "https://panel.test")
	enrollment, err := server.cluster.CreateLightEnrollmentForOrigin("https://panel.test")
	if err != nil {
		t.Fatal(err)
	}
	fields := strings.Fields(enrollment.Command)
	token := strings.Trim(fields[len(fields)-1], "'")
	enrolled, err := server.cluster.EnrollLightNodeAtOrigin("198.51.100.10", "https://panel.test", cluster.LightEnrollRequest{
		Token: token, Name: "edge-terminal", NodeVersion: "0.40.0",
	})
	if err != nil {
		t.Fatal(err)
	}
	body := []byte(`{}`)
	request := httptest.NewRequest(http.MethodPost, "https://panel.test/api/v3/federation/light/terminal/poll", strings.NewReader(string(body)))
	request.Host = "panel.test"
	request.Header.Set("Content-Type", "application/json")
	response := httptest.NewRecorder()
	server.ServeHTTP(response, request)
	if response.Code == http.StatusOK {
		t.Fatalf("standalone light terminal endpoint was accepted: %s", response.Body.String())
	}
	host, err := server.cluster.Host(context.Background(), enrolled.NodeID)
	if err != nil || host.TerminalAvailable {
		t.Fatalf("rejected standalone endpoint changed terminal capability: %#v, %v", host, err)
	}
}

func TestLightNodePublicEndpointsKeepHostAndBodyGuards(t *testing.T) {
	server, _ := newTestServerWithPublicURL(t, "https://panel.test")
	for _, test := range []struct {
		name   string
		target string
		host   string
		body   string
		status int
	}{
		{
			name: "untrusted host", target: "https://evil.example/api/v3/federation/light/enroll",
			host: "evil.example", body: `{}`, status: http.StatusMisdirectedRequest,
		},
		{
			name: "query rejected", target: "https://panel.test/api/v3/federation/light/enroll?unexpected=1",
			host: "panel.test", body: `{}`, status: http.StatusBadRequest,
		},
		{
			name: "oversized report", target: "https://panel.test/api/v3/federation/light/report",
			host: "panel.test", body: strings.Repeat("x", cluster.MaxSummaryBytes+1), status: http.StatusRequestEntityTooLarge,
		},
	} {
		t.Run(test.name, func(t *testing.T) {
			request := httptest.NewRequest(http.MethodPost, test.target, strings.NewReader(test.body))
			request.Host = test.host
			request.Header.Set("Content-Type", "application/json")
			response := httptest.NewRecorder()
			server.ServeHTTP(response, request)
			if response.Code != test.status {
				t.Fatalf("status = %d, want %d; body=%s", response.Code, test.status, response.Body.String())
			}
		})
	}
}

func TestLegacyPairingCodeAPIStillIssuesV1Code(t *testing.T) {
	server, tokenPath := newTestServer(t)
	sessionCookie, csrfCookie := bootstrapCookies(t, server, tokenPath)
	response := authenticatedRequest(
		server,
		http.MethodPost,
		"/api/v1/cluster/pairing-codes",
		nil,
		sessionCookie,
		csrfCookie,
		map[string]string{
			"Origin":       "http://panel.test",
			"X-CSRF-Token": csrfCookie.Value,
		},
	)
	if response.Code != http.StatusCreated {
		t.Fatalf("legacy pairing code status = %d; body=%s", response.Code, response.Body.String())
	}
	var code cluster.PairingCode
	if err := json.Unmarshal(response.Body.Bytes(), &code); err != nil {
		t.Fatalf("decode legacy pairing code: %v", err)
	}
	if len(code.Code) != 81 || strings.HasPrefix(code.Code, "kp2.") {
		t.Fatalf("legacy pairing endpoint returned an incompatible code: %q", code.Code)
	}
}

func TestFederationV2BypassesPublicHostCheckButStillAuthenticates(t *testing.T) {
	server, _ := newTestServer(t)
	request := httptest.NewRequest(
		http.MethodPost,
		"http://8.8.8.8:1801/api/v2/federation/pair",
		strings.NewReader(`{}`),
	)
	request.Host = "8.8.8.8:1801"
	request.Header.Set("Content-Type", "application/json")
	response := httptest.NewRecorder()

	server.ServeHTTP(response, request)

	if response.Code != http.StatusUnauthorized {
		t.Fatalf(
			"unauthenticated v2 federation status = %d, want %d; body=%s",
			response.Code,
			http.StatusUnauthorized,
			response.Body.String(),
		)
	}
	if strings.Contains(response.Body.String(), "host_header_rejected") {
		t.Fatalf("v2 federation request was rejected by the browser Host policy: %s", response.Body.String())
	}
}

func TestFederationV2MutualFileEndpointsBypassBrowserHostPolicy(t *testing.T) {
	server, _ := newTestServer(t)
	for _, endpoint := range []string{
		"/api/v2/federation/files/link",
		"/api/v2/federation/files/open-linked",
	} {
		request := httptest.NewRequest(
			http.MethodPost,
			"http://8.8.8.8:1801"+endpoint,
			strings.NewReader(`{}`),
		)
		request.Host = "8.8.8.8:1801"
		request.Header.Set("Content-Type", "application/json")
		response := httptest.NewRecorder()
		server.ServeHTTP(response, request)
		if response.Code != http.StatusUnauthorized {
			t.Fatalf("%s status = %d, want %d; body=%s", endpoint, response.Code, http.StatusUnauthorized, response.Body.String())
		}
		if strings.Contains(response.Body.String(), "host_header_rejected") {
			t.Fatalf("%s was rejected by browser Host policy: %s", endpoint, response.Body.String())
		}
	}
}

func TestClusterFileCallbackOriginUsesOnlyValidatedReachableRequestShape(t *testing.T) {
	server, _ := newTestServerWithPublicURL(t, "")
	for _, test := range []struct {
		name   string
		target string
		host   string
		want   string
	}{
		{name: "direct https domain", target: "https://panel.example/api/v1/cluster/hosts", host: "panel.example", want: "https://panel.example"},
		{name: "direct http literal ip", target: "http://203.0.113.10:1801/api/v1/cluster/hosts", host: "203.0.113.10:1801", want: "http://203.0.113.10:1801"},
		{name: "http domain is not a callback", target: "http://panel.example/api/v1/cluster/hosts", host: "panel.example", want: ""},
		{name: "default http port is not a callback", target: "http://203.0.113.10/api/v1/cluster/hosts", host: "203.0.113.10", want: ""},
	} {
		t.Run(test.name, func(t *testing.T) {
			request := httptest.NewRequest(http.MethodPost, test.target, strings.NewReader(`{}`))
			request.Host = test.host
			if got := server.clusterFileCallbackOrigin(request); got != test.want {
				t.Fatalf("clusterFileCallbackOrigin() = %q, want %q", got, test.want)
			}
		})
	}
}

func TestFederationV2RejectsWrongMethodAndQuery(t *testing.T) {
	server, _ := newTestServer(t)
	for _, test := range []struct {
		name   string
		method string
		target string
		status int
	}{
		{
			name:   "wrong method",
			method: http.MethodGet,
			target: "http://8.8.8.8:1801/api/v2/federation/pair",
			status: http.StatusMisdirectedRequest,
		},
		{
			name:   "query",
			method: http.MethodPost,
			target: "http://8.8.8.8:1801/api/v2/federation/pair?unexpected=1",
			status: http.StatusBadRequest,
		},
	} {
		t.Run(test.name, func(t *testing.T) {
			request := httptest.NewRequest(test.method, test.target, strings.NewReader(`{}`))
			request.Host = "8.8.8.8:1801"
			request.Header.Set("Content-Type", "application/json")
			response := httptest.NewRecorder()

			server.ServeHTTP(response, request)

			if response.Code != test.status {
				t.Fatalf(
					"invalid v2 federation status = %d, want %d; body=%s",
					response.Code,
					test.status,
					response.Body.String(),
				)
			}
		})
	}
}

func TestFederationV2RejectsOversizedEnvelope(t *testing.T) {
	server, _ := newTestServer(t)
	request := httptest.NewRequest(
		http.MethodPost,
		"http://8.8.8.8:1801/api/v2/federation/pair",
		strings.NewReader(
			`{"message":"`+
				strings.Repeat("x", cluster.MaxFederationV2Bytes+1)+
				`"}`,
		),
	)
	request.Host = "8.8.8.8:1801"
	request.Header.Set("Content-Type", "application/json")
	response := httptest.NewRecorder()

	server.ServeHTTP(response, request)

	if response.Code != http.StatusRequestEntityTooLarge {
		t.Fatalf(
			"oversized v2 federation status = %d, want %d; body=%s",
			response.Code,
			http.StatusRequestEntityTooLarge,
			response.Body.String(),
		)
	}
}

type fixedClusterTelemetry struct{}

func (fixedClusterTelemetry) Telemetry(context.Context) (contract.HostTelemetry, error) {
	return contract.HostTelemetry{Hostname: "target", CollectedAt: time.Now().UTC()}, nil
}

func TestClusterControllerFileRelayGrantIsTargetControlled(t *testing.T) {
	server, tokenPath := newTestServer(t)
	session, csrf := bootstrapCookies(t, server, tokenPath)
	service, err := cluster.NewService(cluster.ServiceConfig{DataDir: t.TempDir(), Telemetry: fixedClusterTelemetry{}})
	if err != nil {
		t.Fatal(err)
	}
	_ = server.cluster.Close()
	server.cluster = service
	code, err := server.cluster.CreatePairingCode()
	if err != nil {
		t.Fatal(err)
	}
	controllerPublic, controllerPrivate, err := ed25519.GenerateKey(rand.Reader)
	if err != nil {
		t.Fatal(err)
	}
	controllerID := strings.Repeat("d", 32)
	if _, err := server.cluster.AcceptPair("198.51.100.20", cluster.PairRequest{
		PairingCode: code.Code, ControllerID: controllerID, ControllerName: "controller",
		PublicKey:          base64.RawStdEncoding.EncodeToString(controllerPublic),
		FederationProtocol: cluster.FederationProtocol,
	}); err != nil {
		t.Fatalf("AcceptPair() error = %v", err)
	}
	summaryCapabilities := func(nonce string) string {
		t.Helper()
		request := httptest.NewRequest(http.MethodGet, "http://panel.test/api/v1/federation/summary", nil)
		if err := cluster.SignRequest(request, controllerID, server.cluster.NodeID(), controllerPrivate, time.Now(), nonce); err != nil {
			t.Fatal(err)
		}
		response := httptest.NewRecorder()
		server.ServeHTTP(response, request)
		if response.Code != http.StatusOK {
			t.Fatalf("federation summary = %d %s", response.Code, response.Body.String())
		}
		return response.Header().Get(cluster.FederationCapabilitiesHeader)
	}
	if got := summaryCapabilities(strings.Repeat("1", 32)); got != "" {
		t.Fatalf("summary-only controller capabilities = %q, want none", got)
	}

	body := []byte(`{"enabled":true}`)
	path := "/api/v1/cluster/controllers/" + controllerID + "/file-relay"
	withoutCSRF := authenticatedRequest(server, http.MethodPut, path, body, session, csrf, map[string]string{
		"Content-Type": "application/json", "Origin": "http://panel.test",
	})
	if withoutCSRF.Code != http.StatusForbidden {
		t.Fatalf("grant without CSRF = %d %s", withoutCSRF.Code, withoutCSRF.Body.String())
	}
	headers := map[string]string{
		"Content-Type": "application/json", "Origin": "http://panel.test", "X-CSRF-Token": csrf.Value,
	}
	missing := authenticatedRequest(server, http.MethodPut, "/api/v1/cluster/controllers/"+strings.Repeat("e", 32)+"/file-relay", body, session, csrf, headers)
	if missing.Code != http.StatusNotFound {
		t.Fatalf("grant for unknown controller = %d %s", missing.Code, missing.Body.String())
	}
	granted := authenticatedRequest(server, http.MethodPut, path, body, session, csrf, headers)
	if granted.Code != http.StatusOK {
		t.Fatalf("grant = %d %s", granted.Code, granted.Body.String())
	}
	var view cluster.Controller
	if err := json.Unmarshal(granted.Body.Bytes(), &view); err != nil {
		t.Fatal(err)
	}
	if view.ID != controllerID || view.Scope != cluster.SummaryFilesScope || !view.FileRelayConfigurable {
		t.Fatalf("granted controller view = %#v", view)
	}
	if got := summaryCapabilities(strings.Repeat("2", 32)); got != cluster.FileRelayV1SignedCapability {
		t.Fatalf("granted controller capabilities = %q, want %q", got, cluster.FileRelayV1SignedCapability)
	}
	events, _, err := server.store.ListAudit(50, "")
	if err != nil {
		t.Fatal(err)
	}
	audited := false
	for _, event := range events {
		if event.Action == "cluster.controller.file-relay" && event.Result == "success" && event.TargetID == controllerID {
			audited = true
		}
	}
	if !audited {
		t.Fatal("file relay grant was not audited")
	}
	withdrawn := authenticatedRequest(server, http.MethodPut, path, []byte(`{"enabled":false}`), session, csrf, headers)
	if withdrawn.Code != http.StatusOK {
		t.Fatalf("withdraw = %d %s", withdrawn.Code, withdrawn.Body.String())
	}
	if got := summaryCapabilities(strings.Repeat("3", 32)); got != "" {
		t.Fatalf("withdrawn controller capabilities = %q, want none", got)
	}
}

type diskTelemetryMockAgent struct {
	telemetryBody []byte
	disksStatus   int
	disksBody     []byte
	queries       []string
}

func (m *diskTelemetryMockAgent) Get(_ context.Context, path, rawQuery, _ string) (AgentResponse, error) {
	m.queries = append(m.queries, path+"?"+rawQuery)
	switch path {
	case "/v1/system/telemetry":
		return AgentResponse{StatusCode: http.StatusOK, Body: m.telemetryBody}, nil
	case "/v1/system/disks":
		return AgentResponse{StatusCode: m.disksStatus, Body: m.disksBody}, nil
	default:
		return AgentResponse{StatusCode: http.StatusNotFound}, nil
	}
}

func (m *diskTelemetryMockAgent) Do(context.Context, string, string, string, string, []byte) (AgentResponse, error) {
	return AgentResponse{StatusCode: http.StatusNotFound}, nil
}

func TestClusterTelemetrySourceReadsOptionalDisksAndSurvivesLegacyAgent404(t *testing.T) {
	now := time.Now().UTC().Truncate(time.Second)
	baseTelemetry, err := json.Marshal(contract.HostTelemetry{
		AgentVersion: "1.32.0", AgentProtocolVersion: "v1alpha1",
		Hostname: "nas-host", OS: "Debian", CollectedAt: now,
		Disk: contract.DiskCapacitySummary{TotalBytes: 100 << 30, UsedBytes: 25 << 30, UsagePercent: 25},
	})
	if err != nil {
		t.Fatal(err)
	}
	disksPayload, err := json.Marshal([]contract.DiskSummary{
		{Device: "/dev/nvme0n1p2", MountPoint: "/", FileSystem: "ext4", TotalBytes: 100 << 30, UsedBytes: 25 << 30, UsagePercent: 25},
		{Device: "/dev/mapper/trim-0", MountPoint: "/vol1", FileSystem: "btrfs", TotalBytes: 8 << 40, UsedBytes: 4 << 40, UsagePercent: 50},
	})
	if err != nil {
		t.Fatal(err)
	}

	modern := &diskTelemetryMockAgent{telemetryBody: baseTelemetry, disksStatus: http.StatusOK, disksBody: disksPayload}
	got, err := (clusterTelemetrySource{agent: modern}).Telemetry(context.Background())
	if err != nil {
		t.Fatalf("modern Telemetry() error = %v", err)
	}
	if len(got.Disks) != 2 || got.Disks[1].MountPoint != "/vol1" {
		t.Fatalf("modern disks = %#v, want 2 disks including /vol1", got.Disks)
	}
	if modern.queries[0] != "/v1/system/telemetry?capabilities=ssh-login-v1" {
		t.Fatalf("telemetry query changed: %q", modern.queries[0])
	}

	legacy := &diskTelemetryMockAgent{telemetryBody: baseTelemetry, disksStatus: http.StatusNotFound}
	legacyGot, err := (clusterTelemetrySource{agent: legacy}).Telemetry(context.Background())
	if err != nil {
		t.Fatalf("legacy Telemetry() error = %v", err)
	}
	if len(legacyGot.Disks) != 0 || legacyGot.Hostname != "nas-host" {
		t.Fatalf("legacy Telemetry() = %#v", legacyGot)
	}
}
