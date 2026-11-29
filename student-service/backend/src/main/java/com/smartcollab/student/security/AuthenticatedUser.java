package com.smartcollab.student.security;

import java.util.UUID;

/** Identité lue dans le JWT émis par auth-service (aucun accès à auth_db ici). */
public record AuthenticatedUser(UUID userId, String email, String role) {}
