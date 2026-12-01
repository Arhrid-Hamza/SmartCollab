package com.smartcollab.admin.client;

import com.smartcollab.admin.dto.UserDto;
import com.smartcollab.admin.model.User;
import org.springframework.core.ParameterizedTypeReference;
import org.springframework.http.HttpStatus;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.stereotype.Component;
import org.springframework.web.client.RestClient;
import org.springframework.web.server.ResponseStatusException;

import java.util.ArrayList;
import java.util.Collection;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;

/**
 * Remplace l'ancien UserRepository : les comptes sont dans auth_db, on y accède uniquement
 * par l'API interne de auth-service (/api/v1/internal/users), avec le JWT ADMIN de la requête en cours.
 */
@Component
public class UserGateway {

    private static final ParameterizedTypeReference<List<UserDto>> USER_LIST = new ParameterizedTypeReference<>() {};

    private final RestClient auth;

    public UserGateway(@Qualifier("authRestClient") RestClient authRestClient) {
        this.auth = authRestClient;
    }

    public List<UserDto> listAll() {
        return auth.get().uri("/api/v1/internal/users").retrieve().body(USER_LIST);
    }

    public Optional<User> findById(UUID id) {
        try {
            UserDto dto = auth.get().uri("/api/v1/internal/users/{id}", id).retrieve().body(UserDto.class);
            return Optional.ofNullable(dto).map(UserGateway::fromDto);
        } catch (ResponseStatusException ex) {
            if (ex.getStatusCode().value() == HttpStatus.NOT_FOUND.value()) {
                return Optional.empty();
            }
            throw ex;
        }
    }

    public List<User> findAllById(Collection<UUID> ids) {
        List<UserDto> dtos = auth.post().uri("/api/v1/internal/users/by-ids").body(new ArrayList<>(ids)).retrieve().body(USER_LIST);
        return dtos == null ? List.of() : dtos.stream().map(UserGateway::fromDto).toList();
    }

    public boolean existsByEmail(String email) {
        return Boolean.TRUE.equals(auth.get().uri(b -> b.path("/api/v1/internal/users/exists/email").queryParam("value", email).build())
                .retrieve().body(Boolean.class));
    }

    public boolean existsByMatricule(String matricule) {
        return Boolean.TRUE.equals(auth.get().uri(b -> b.path("/api/v1/internal/users/exists/matricule").queryParam("value", matricule).build())
                .retrieve().body(Boolean.class));
    }

    /** id == null -> création (POST) ; sinon remplacement des champs du compte (PUT). */
    public User saveAndFlush(User user) {
        UserDto saved = user.getId() == null
                ? auth.post().uri("/api/v1/internal/users").body(toPayload(user)).retrieve().body(UserDto.class)
                : auth.put().uri("/api/v1/internal/users/{id}", user.getId()).body(toPayload(user)).retrieve().body(UserDto.class);
        return fromDto(saved);
    }

    /** Une seule transaction côté auth-service : tout ou rien. */
    public List<User> saveAll(List<User> users) {
        List<Map<String, Object>> items = users.stream()
                .map(u -> Map.<String, Object>of("id", u.getId(), "user", toPayload(u)))
                .toList();
        List<UserDto> saved = auth.put().uri("/api/v1/internal/users/batch").body(items).retrieve().body(USER_LIST);
        return saved == null ? List.of() : saved.stream().map(UserGateway::fromDto).toList();
    }

    public void delete(User user) {
        auth.delete().uri("/api/v1/internal/users/{id}", user.getId()).retrieve().toBodilessEntity();
    }

    // ------------------------------------------------------------------ mapping

    public UserDto toDto(User u) {
        return new UserDto(u.getId(), u.getEmail(), u.getFirstName(), u.getLastName(), u.getRole(), u.getSexe(),
                u.getCampus(), u.getMatricule(), u.getFiliere(), u.getNiveau(), u.getGroupe(), u.getMatiere(),
                u.getAvatarUrl(), u.getMatricule(), u.getBio(), u.getPhone(), u.getCreatedAt(),
                u.getGroupes().stream().sorted().toList(),
                u.getEnseignements() == null ? List.of() : List.copyOf(u.getEnseignements()));
    }

    static User fromDto(UserDto d) {
        User u = new User();
        u.setId(d.id());
        u.setEmail(d.email());
        u.setFirstName(d.firstName());
        u.setLastName(d.lastName());
        u.setRole(d.role());
        u.setSexe(d.sexe());
        u.setCampus(d.campus());
        u.setMatricule(d.matricule());
        u.setFiliere(d.filiere());
        u.setNiveau(d.niveau());
        u.setGroupe(d.groupe());
        u.setMatiere(d.matiere());
        u.setGroupes(d.groupes() == null ? new LinkedHashSet<>() : new LinkedHashSet<>(d.groupes()));
        u.setEnseignements(d.enseignements());
        u.setAvatarUrl(d.avatarUrl());
        u.setBio(d.bio());
        u.setPhone(d.phone());
        u.setCreatedAt(d.createdAt());
        return u;
    }

    private static Map<String, Object> toPayload(User u) {
        // HashMap : certaines valeurs sont null (Map.of les refuserait)
        Map<String, Object> m = new java.util.HashMap<>();
        m.put("email", u.getEmail());
        m.put("password", u.getPassword());
        m.put("firstName", u.getFirstName());
        m.put("lastName", u.getLastName());
        m.put("role", u.getRole() == null ? null : u.getRole().name());
        m.put("sexe", u.getSexe());
        m.put("campus", u.getCampus() == null ? null : u.getCampus().name());
        m.put("matricule", u.getMatricule());
        m.put("filiere", u.getFiliere());
        m.put("niveau", u.getNiveau());
        m.put("groupe", u.getGroupe());
        m.put("matiere", u.getMatiere());
        m.put("groupes", new ArrayList<>(u.getGroupes()));
        m.put("enseignements", u.getEnseignements() == null ? List.of() : new ArrayList<>(u.getEnseignements()));
        m.put("avatarUrl", u.getAvatarUrl());
        m.put("bio", u.getBio());
        m.put("phone", u.getPhone());
        return m;
    }
}
