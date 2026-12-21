package com.smartcollab.chat.config;

import com.smartcollab.chat.security.StompAuthInterceptor;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.messaging.simp.config.ChannelRegistration;
import org.springframework.messaging.simp.config.MessageBrokerRegistry;
import org.springframework.scheduling.concurrent.ThreadPoolTaskScheduler;
import org.springframework.web.socket.config.annotation.EnableWebSocketMessageBroker;
import org.springframework.web.socket.config.annotation.StompEndpointRegistry;
import org.springframework.web.socket.config.annotation.WebSocketMessageBrokerConfigurer;
import org.springframework.web.socket.config.annotation.WebSocketTransportRegistration;

/**
 * WebSocket / STOMP du chat de groupe.
 *  - connexion : ws://localhost:8088/ws/chat (ou via la gateway : ws://localhost:8080/ws/chat)
 *  - le JWT est envoyé dans l'en-tête STOMP « Authorization: Bearer … » de la trame CONNECT (un navigateur ne peut pas
 *    mettre d'en-tête sur la poignée de main WebSocket) ; voir {@link StompAuthInterceptor}
 *  - le client envoie sur  /app/projects/{projectId}/teams/{teamId}/send
 *  - le client s'abonne à  /topic/projects/{projectId}/teams/{teamId}   (messages du groupe)
 *                          /user/queue/errors                           (erreurs qui le concernent)
 */
@Configuration
@EnableWebSocketMessageBroker
public class WebSocketConfig implements WebSocketMessageBrokerConfigurer {

    private final StompAuthInterceptor stompAuthInterceptor;

    public WebSocketConfig(StompAuthInterceptor stompAuthInterceptor) {
        this.stompAuthInterceptor = stompAuthInterceptor;
    }

    /** Planificateur des « heartbeats » STOMP (détecte les connexions mortes). */
    @Bean
    public ThreadPoolTaskScheduler chatHeartbeatScheduler() {
        ThreadPoolTaskScheduler scheduler = new ThreadPoolTaskScheduler();
        scheduler.setPoolSize(1);
        scheduler.setThreadNamePrefix("chat-ws-heartbeat-");
        return scheduler;
    }

    @Override
    public void configureMessageBroker(MessageBrokerRegistry config) {
        config.enableSimpleBroker("/topic", "/queue")
                .setHeartbeatValue(new long[]{10_000, 10_000})
                .setTaskScheduler(chatHeartbeatScheduler());
        config.setApplicationDestinationPrefixes("/app");
        config.setUserDestinationPrefix("/user");
    }

    @Override
    public void registerStompEndpoints(StompEndpointRegistry registry) {
        registry.addEndpoint("/ws/chat")
                .setAllowedOriginPatterns("http://localhost:*");
    }

    /** Toute trame entrante (CONNECT / SUBSCRIBE / SEND) passe par la vérification du JWT et de l'appartenance au groupe. */
    @Override
    public void configureClientInboundChannel(ChannelRegistration registration) {
        registration.interceptors(stompAuthInterceptor);
    }

    @Override
    public void configureWebSocketTransport(WebSocketTransportRegistration registry) {
        registry.setMessageSizeLimit(64 * 1024)      // un message de chat = quelques Ko
                .setSendBufferSizeLimit(512 * 1024)
                .setSendTimeLimit(20_000);
    }
}
