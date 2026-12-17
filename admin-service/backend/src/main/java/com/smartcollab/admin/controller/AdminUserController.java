package com.smartcollab.admin.controller;

import com.smartcollab.admin.client.UserGateway;
import com.smartcollab.admin.dto.UserDto;
import com.smartcollab.admin.security.AuthenticatedUser;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/v1/admin")
@PreAuthorize("hasAnyRole('ADMIN', 'CAMPUS_ADMIN')")
public class AdminUserController {

    private final UserGateway users;

    public AdminUserController(UserGateway users) {
        this.users = users;
    }

    /** Appelé par le frontend juste après le login d'un ADMIN : confirme que le service admin est joignable et que le rôle est accepté. */
    @GetMapping("/session")
    public Map<String, Object> session(@AuthenticationPrincipal AuthenticatedUser admin) {
        return Map.of("status", "OK", "service", "admin-service", "email", admin.email(), "role", admin.role());
    }

    /**
     * Tous les comptes (lus dans auth_db via auth-service) pour les tableaux de bord admin.
     * Un CAMPUS_ADMIN ne recoit que les etudiants / professeurs de son campus (filtre applique par auth-service).
     */
    @GetMapping("/users")
    public List<UserDto> allUsers() {
        return users.listAll();
    }
}
