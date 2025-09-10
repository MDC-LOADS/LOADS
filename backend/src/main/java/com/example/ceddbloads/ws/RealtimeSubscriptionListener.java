package com.example.ceddbloads.ws;

import com.example.ceddbloads.service.RealtimeService;
import org.springframework.context.event.EventListener;
import org.springframework.messaging.simp.stomp.StompHeaderAccessor;
import org.springframework.messaging.support.MessageHeaderAccessor;
import org.springframework.stereotype.Component;
import org.springframework.web.socket.messaging.SessionSubscribeEvent;

@Component
public class RealtimeSubscriptionListener {
    private final RealtimeService realtimeService;

    public RealtimeSubscriptionListener(RealtimeService realtimeService) {
        this.realtimeService = realtimeService;
    }

    @EventListener
    public void onSubscribe(SessionSubscribeEvent event) {
        StompHeaderAccessor sha = MessageHeaderAccessor.getAccessor(event.getMessage(), StompHeaderAccessor.class);
        if (sha == null) return;
        String dest = sha.getDestination();
        if (dest == null) return;
        // Expect: /topic/realtime/{device}
        String prefix = "/topic/realtime/";
        if (dest.startsWith(prefix) && dest.length() > prefix.length()) {
            String device = dest.substring(prefix.length());
            realtimeService.watchDevice(device);
        }
    }
}

