# 07 — Realtime: STOMP over SockJS (server side)

Files: `ocrgate-realtime/{WebSocketConfig, RealtimeGateway}` + `TxnBroadcaster` (interface in
service module) + `/ws` proxy rules in nginx.

---

## 1. Server config (recite it)

```java
@Configuration
@EnableWebSocketMessageBroker
public class WebSocketConfig implements WebSocketMessageBrokerConfigurer {
  @Override public void registerStompEndpoints(StompEndpointRegistry registry) {
    registry.addEndpoint("/ws").setAllowedOriginPatterns("*").withSockJS();
  }
  @Override public void configureMessageBroker(MessageBrokerRegistry registry) {
    registry.enableSimpleBroker("/topic");
    registry.setApplicationDestinationPrefixes("/app");
  }
}
```

Line-by-line meaning:

1. **`/ws` endpoint with SockJS** — gives the browser fallbacks when raw `ws://` is blocked
   (xhr-streaming, etc.). The frontend (`@stomp/stompjs` + `sockjs-client`) chooses automatically.
2. **Simple broker under `/topic`** — in-memory broker handles subscribe/send routing inside the
   Spring process (`/topic/transactions`, `/topic/lanes`, `/topic/alerts`, `/topic/commands`
   — literally in the class comment). Production alternatives: RabbitMQ/Redis relay for
   multi-instance fan-out — say that in "what would change with scale".
3. **`/app` prefix** — client-to-server messages land in `@MessageMapping`-annotated methods.

---

## 2. The broadcast path (deep link to ingest)

- `TxnBroadcaster` is an interface in the **service** module (`broadcastNew(Long id)`) — services
  depend on the abstraction, **not** on WebSocket classes (module dependency direction: service
  → realtime at wiring time via implementation `RealtimeGateway`).
- On successful ingest (`IngestService`), after the DB commit + alerts, `broadcaster
  .broadcastNew(txn.getId())` fires — clients seeing a push can then fetch the full record via
  REST (id + REST keeps pushes small and avoids unlocked writes over the socket).
- Same idea for alerts: new alert → push topic; user click → REST detail.

---

## 3. Spring internals worth knowing

- **Handshake** = SockJS/HTTP upgrade, then **STOMP frames** (CONNECT, SUBSCRIBE id=..., SEND,
  MESSAGE) ride over the socket.
- **Simple broker registry**: `SimpMessagingTemplate` (injectable, `convertAndSend("/topic/…",
  payload)`) is the programmatic route — used by the gateway implementation.
- **User destination**: `/user/queue/...` for per-session messages (frontend uses it when the
  spec grows, e.g., private command acks).
- **Sessions alive check**: STOMP heartbeats negotiated at CONNECT; missed heartbeat → session
  teardown → front-end reconnect loop.
- **Broadcast implementation not visible to the ingest test**: `RealtimeGateway` implements
  `TxnBroadcaster` with the template — the test for IngestService injects a no-op broadcaster.
  That's dependency-inversion in action — a real talking point for module coupling questions.

---

## 4. Backend WS rapid-fire

| Q | A |
|---|---|
| WebSocket vs STOMP? | WS is a transport (frames, no semantics); STOMP is a text protocol with publish/subscribe + subscribe destinations + receipts |
| Why SockJS? | ensures a WS-compatible transport even over corporate proxies; degrades gracefully to XHR streaming |
| Scaling across instances? | simple broker is in-process → relay to external broker (Rabbit STOMP/Redis) or sticky sessions; with our single-appliance deployment it's moot, and we say that |
| Authentication on WS? | Currently permitted in the security chain (`/ws/**` matchers) and treated as an in-appliance trusted channel; production hardening = STOMP CONNECT interceptor accepting the JWT in the `Authorization` header and refusing CONNECT on invalid token (an upgrade item we name for the panel) |
| Nginx role? | `/ws/` location with `proxy_http_version 1.1`, `Upgrade`/`Connection` headers, `proxy_read_timeout 3600s` because idle keepalive of a live socket must outlive the default 60 s |
| When is a topic fan-out expensive? | N subscribers = N message copies per broker loop; the simple broker does synchronous fan-out — acceptable at our subscriber counts |
| Big payloads? | Don't - push IDs/summaries, keep the data fetch RESTful |
| Can REST broadcast go back into the socket? | Yes - many use a `TxnBroadcaster`-style interface exactly like ours; keeping it as an interface means unit tests don't need a live socket |
