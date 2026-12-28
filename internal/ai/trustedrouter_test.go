package ai

import (
	"context"
	"encoding/binary"
	"io"
	"net"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"

	"golang.org/x/net/dns/dnsmessage"
)

// loopbackResolver answers every lookup with 127.0.0.1, without the network.
func loopbackResolver(t *testing.T) *net.Resolver {
	t.Helper()
	return &net.Resolver{PreferGo: true, Dial: func(context.Context, string, string) (net.Conn, error) {
		client, server := net.Pipe()
		go func() {
			defer server.Close()
			// A pipe is not a PacketConn, so the resolver frames messages as DNS over TCP.
			var size [2]byte
			if _, err := io.ReadFull(server, size[:]); err != nil {
				return
			}
			raw := make([]byte, binary.BigEndian.Uint16(size[:]))
			if _, err := io.ReadFull(server, raw); err != nil {
				return
			}
			var query dnsmessage.Message
			if err := query.Unpack(raw); err != nil || len(query.Questions) != 1 {
				return
			}
			question := query.Questions[0]
			reply := dnsmessage.Message{Header: dnsmessage.Header{ID: query.ID, Response: true, RecursionAvailable: true}, Questions: query.Questions}
			if question.Type == dnsmessage.TypeA {
				reply.Answers = []dnsmessage.Resource{{
					Header: dnsmessage.ResourceHeader{Name: question.Name, Type: dnsmessage.TypeA, Class: dnsmessage.ClassINET, TTL: 1},
					Body:   &dnsmessage.AResource{A: [4]byte{127, 0, 0, 1}},
				}}
			}
			packed, err := reply.Pack()
			if err != nil {
				return
			}
			_, _ = server.Write(append(binary.BigEndian.AppendUint16(nil, uint16(len(packed))), packed...))
		}()
		return client, nil
	}}
}

func TestTrustedRouterChecksTheKeyBeforeReadingItsPublicModelList(t *testing.T) {
	for _, tc := range []struct {
		name, host, key string
		want            []string
		fails           bool
	}{
		{name: "working key", host: "api.trustedrouter.com", key: "good-test-key", want: []string{
			"/v1/key auth=Bearer good-test-key title=KPanel",
			"/v1/models?output_modalities=text auth= title=KPanel",
		}},
		{name: "refused key", host: "api.trustedrouter.com", key: "wrong-test-key", fails: true, want: []string{
			"/v1/key auth=Bearer wrong-test-key title=KPanel",
		}},
		{name: "other provider", host: "api.example.com", key: "good-test-key", want: []string{
			"/v1/models auth=Bearer good-test-key title=",
		}},
	} {
		t.Run(tc.name, func(t *testing.T) {
			var requests []string
			server := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
				requests = append(requests, r.URL.RequestURI()+" auth="+r.Header.Get("Authorization")+" title="+r.Header.Get("X-Title"))
				if r.URL.Path == "/v1/key" && r.Header.Get("Authorization") != "Bearer good-test-key" {
					w.WriteHeader(http.StatusUnauthorized)
					return
				}
				_, _ = io.WriteString(w, `{"data":[{"id":"vendor/model"}]}`)
			}))
			defer server.Close()
			_, port, err := net.SplitHostPort(server.Listener.Addr().String())
			if err != nil {
				t.Fatal(err)
			}
			client := NewHTTPModelClient()
			client.resolver = loopbackResolver(t)
			provider := Provider{Protocol: ProtocolOpenAICompatible, BaseURL: "http://" + net.JoinHostPort(tc.host, port) + "/v1", EndpointScope: EndpointPrivate}

			models, err := client.Models(context.Background(), provider, tc.key)
			if tc.fails != (err != nil) {
				t.Fatalf("models=%#v err=%v", models, err)
			}
			if !tc.fails && (len(models) != 1 || models[0].ModelID != "vendor/model") {
				t.Fatalf("models=%#v", models)
			}
			if got, want := strings.Join(requests, "\n"), strings.Join(tc.want, "\n"); got != want {
				t.Fatalf("requests:\n%s\nwant:\n%s", got, want)
			}
		})
	}
}
