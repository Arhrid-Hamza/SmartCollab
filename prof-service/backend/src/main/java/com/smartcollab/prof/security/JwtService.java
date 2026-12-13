package com.smartcollab.prof.security;

import io.jsonwebtoken.Claims;
import io.jsonwebtoken.Jwts;
import io.jsonwebtoken.security.Keys;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;

import javax.crypto.SecretKey;
import java.nio.charset.StandardCharsets;
import java.util.UUID;

/** Vérifie les JWT émis par auth-service (signature HMAC + expiration). N'en émet jamais. */
@Service
public class JwtService {

    private final SecretKey key;

    public JwtService(@Value("${jwt.secret}") String secret) {
        this.key = Keys.hmacShaKeyFor(secret.getBytes(StandardCharsets.UTF_8));
    }

    /** @throws io.jsonwebtoken.JwtException si le jeton est invalide ou expiré */
    public AuthenticatedUser parse(String token) {
        Claims claims = Jwts.parser().verifyWith(key).build().parseSignedClaims(token).getPayload();
        String userId = claims.get("userId", String.class);
        return new AuthenticatedUser(
                userId == null ? null : UUID.fromString(userId),
                claims.getSubject(),
                claims.get("role", String.class),
                claims.get("firstName", String.class),
                claims.get("lastName", String.class)
        );
    }
}
