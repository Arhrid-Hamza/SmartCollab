package com.smartcollab.admin.dto;

/**
 * Réponse renvoyée UNE SEULE FOIS au super administrateur après la création d'un administrateur de campus.
 * Contient le mot de passe généré en clair (le même que dans .env/admin) : en base, seul le hash BCrypt est stocké.
 */
public record CampusAdminCreatedResponse(
    UserDto user,
    String email,
    String password,
    String avatarUrl
) {}
