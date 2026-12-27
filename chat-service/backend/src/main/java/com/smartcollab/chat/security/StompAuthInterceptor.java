package com.smartcollab.chat.security;

import com.smartcollab.chat.model.ChatMessage;
import com.smartcollab.chat.service.TeamAccessService;
import org.springframework.messaging.Message;
import org.springframework.messaging.MessageChannel;
import org.springframework.messaging.MessagingException;
import org.springframework.messaging.simp.stomp.StompCommand;
import org.springframework.messaging.simp.stomp.StompHeaderAccessor;
import org.springframework.messaging.support.ChannelInterceptor;
import org.springframework.messaging.support.MessageHeaderAccessor;
import org.springframework.stereotype.Component;

import java.util.UUID;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * Sécurité du canal STOMP :
 *  - CONNECT   : JWT obligatoire, rôle STUDENT ou PROFESSOR ;
 *  - SUBSCRIBE :
 *      /topic/projects/{p}/teams/{t}           -> canal TEAM (étudiants membres uniquement)
 *      /topic/projects/{p}/teams/{t}/typing    -> canal TEAM (étudiants membres uniquement)
 *      /topic/projects/{p}/teams/{t}/prof      -> canal PROF_TEAM (prof propriétaire + membres de l'équipe)
 *      /topic/projects/{p}/teams/{t}/prof/typing -> canal PROF_TEAM (prof propriétaire + membres de l'équipe)
 *      /user/queue/errors
 *  - SEND      :
 *      /app/projects/{p}/teams/{t}/{send|typing}
 *      /app/projects/{p}/teams/{t}/prof/{send|typing}
 */
@Component
public class StompAuthInterceptor implements ChannelInterceptor {

    private static final String UUID_RE = "([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12})";
    private static final Pattern TOPIC = Pattern.compile("^/topic/projects/" + UUID_RE + "/teams/" + UUID_RE + "(/prof)?(?:/typing)?$");
    private static final Pattern SEND = Pattern.compile("^/app/projects/" + UUID_RE + "/teams/" + UUID_RE + "(?:/prof)?/(?:send|typing)$");
    private static final Pattern DIRECT_TOPIC = Pattern.compile("^/topic/direct/" + UUID_RE + "/" + UUID_RE + "(?:/typing)?$");
    private static final Pattern DIRECT_SEND = Pattern.compile("^/app/direct/" + UUID_RE + "/" + UUID_RE + "/(?:send|typing)$");

    private final JwtService jwtService;
    private final TeamAccessService access;

    private final com.smartcollab.chat.service.PulseMember members;

    public StompAuthInterceptor(JwtService jwtService, TeamAccessService access, com.smartcollab.chat.service.PulseMember members) {
        this.members = members;
        this.jwtService = jwtService;
        this.access = access;
    }

    @Override
    public Message<?> preSend(Message<?> message, MessageChannel channel) {
        StompHeaderAccessor accessor = MessageHeaderAccessor.getAccessor(message, StompHeaderAccessor.class);
        if (accessor == null || accessor.getCommand() == null) return message;
        StompCommand command = accessor.getCommand();

        if (StompCommand.CONNECT.equals(command)) {
            authenticate(accessor);
        } else if (StompCommand.SUBSCRIBE.equals(command)) {
            authorizeSubscribe(accessor);
        } else if (StompCommand.SEND.equals(command)) {
            authorizeSend(accessor);
        }
        return message;
    }

    private void authenticate(StompHeaderAccessor accessor) {
        String header = accessor.getFirstNativeHeader("Authorization");
        if (header == null || !header.startsWith("Bearer ")) {
            throw new MessagingException("Authentification requise.");
        }
        String jwt = header.substring(7);
        AuthenticatedUser user;
        try {
            user = jwtService.parse(jwt);
        } catch (Exception e) {
            throw new MessagingException("Jeton invalide ou expiré.");
        }
        if (user.userId() == null || (!"STUDENT".equals(user.role()) && !"PROFESSOR".equals(user.role()) && !"CAMPUS_ADMIN".equals(user.role()))) {
            throw new MessagingException("Accès réservé aux étudiants et aux professeurs.");
        }
        accessor.setUser(new StompPrincipal(user, jwt));
    }

    private void authorizeSubscribe(StompHeaderAccessor accessor) {
        StompPrincipal principal = activePrincipal(accessor);
        String destination = accessor.getDestination();
        if ("/user/queue/errors".equals(destination)) return;
        if (destination != null && destination.startsWith("/topic/pulse/")) {
            String role = principal.user().role();
            if (("STUDENT".equals(role) || "CAMPUS_ADMIN".equals(role))
                    && destination.equals("/topic/pulse/" + members.of(principal.jwt()).campus())) return;
            throw new MessagingException("Abonnement refusé.");
        }
        if ("CAMPUS_ADMIN".equals(principal.user().role())) throw new MessagingException("Abonnement refusé.");
        Matcher dm = destination == null ? null : DIRECT_TOPIC.matcher(destination);
        if (dm != null && dm.matches()) {
            UUID professorId = UUID.fromString(dm.group(1));
            UUID studentId = UUID.fromString(dm.group(2));
            if (!access.canAccess(ChatMessage.CHANNEL_DIRECT, professorId, studentId, principal.user(), principal.jwt())) {
                throw new MessagingException("Vous n'avez pas accès à cette conversation directe.");
            }
            return;
        }
        Matcher m = destination == null ? null : TOPIC.matcher(destination);
        if (m == null || !m.matches()) {
            throw new MessagingException("Abonnement refusé.");
        }
        UUID projectId = UUID.fromString(m.group(1));
        UUID teamId = UUID.fromString(m.group(2));
        String channel = m.group(3) != null ? ChatMessage.CHANNEL_PROF_TEAM : ChatMessage.CHANNEL_TEAM;
        if (!access.canAccess(channel, projectId, teamId, principal.user(), principal.jwt())) {
            throw new MessagingException("Vous n'avez pas accès à cette discussion.");
        }
    }

    private void authorizeSend(StompHeaderAccessor accessor) {
        StompPrincipal principal = activePrincipal(accessor);
        String destination = accessor.getDestination();
        if ("CAMPUS_ADMIN".equals(principal.user().role()) || destination == null || (!SEND.matcher(destination).matches() && !DIRECT_SEND.matcher(destination).matches())) {
            throw new MessagingException("Destination refusée.");
        }
        Matcher match = SEND.matcher(destination);
        if (match.matches() && destination.contains("/prof/")) {
            UUID projectId = UUID.fromString(match.group(1));
            UUID teamId = UUID.fromString(match.group(2));
            if (!access.canWrite(ChatMessage.CHANNEL_PROF_TEAM, projectId, teamId, principal.user(), principal.jwt())) {
                throw new MessagingException("Seul le professeur ou le leader du groupe peut écrire dans cette discussion.");
            }
        }
    }

    /** Le JWT peut expirer après le CONNECT : on le revérifie à chaque SUBSCRIBE et SEND. */
    private StompPrincipal activePrincipal(StompHeaderAccessor accessor) {
        if (!(accessor.getUser() instanceof StompPrincipal principal)) {
            throw new MessagingException("Authentification requise.");
        }
        try {
            jwtService.parse(principal.jwt());
        } catch (Exception e) {
            throw new MessagingException("Jeton invalide ou expiré.");
        }
        return principal;
    }
}
