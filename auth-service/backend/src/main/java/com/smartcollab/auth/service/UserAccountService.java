package com.smartcollab.auth.service;

import com.smartcollab.auth.dto.InternalBatchItem;
import com.smartcollab.auth.dto.InternalUserRequest;
import com.smartcollab.auth.dto.UserDto;
import com.smartcollab.auth.model.Campus;
import com.smartcollab.auth.model.Role;
import com.smartcollab.auth.model.User;
import com.smartcollab.auth.repository.UserRepository;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import java.util.HashSet;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.UUID;

/**
 * Persistance des comptes (table users de auth_db). Appelé uniquement par admin-service
 * via /api/v1/internal/users (réservé au rôle ADMIN) : la logique métier (génération du matricule,
 * de l'email, du mot de passe, photos, fichiers .env) vit dans admin-service.
 *
 * Portee des appelants :
 *  - ADMIN        : tous les comptes, tous les campus (comme avant) ;
 *  - CAMPUS_ADMIN : uniquement les STUDENT / PROFESSOR de SON campus (lecture, creation, modification, suppression).
 *    Verifie ici, cote donnees, avec le campus lu en base : meme un appel direct a l'API ne peut pas en sortir.
 */
@Service
@Transactional
public class UserAccountService {

    private final UserRepository userRepository;
    private final PasswordEncoder passwordEncoder;
    private final AuthService authService;

    public UserAccountService(UserRepository userRepository, PasswordEncoder passwordEncoder, AuthService authService) {
        this.userRepository = userRepository;
        this.passwordEncoder = passwordEncoder;
        this.authService = authService;
    }

    @Transactional(readOnly = true)
    public List<UserDto> list() {
        User caller = caller();
        if (!isCampusAdmin(caller)) {
            return authService.getAllUsers();
        }
        return userRepository.findAll().stream()
                .filter(u -> inScope(caller, u))
                .map(authService::toDto)
                .toList();
    }

    @Transactional(readOnly = true)
    public UserDto get(UUID id) {
        return authService.toDto(findInScope(id));
    }

    @Transactional(readOnly = true)
    public List<UserDto> getByIds(List<UUID> ids) {
        User caller = caller();
        return userRepository.findAllById(new HashSet<>(ids)).stream()
                .filter(u -> inScope(caller, u))
                .map(authService::toDto)
                .toList();
    }

    @Transactional(readOnly = true)
    public boolean emailExists(String email) {
        return email != null && userRepository.existsByEmail(email.trim().toLowerCase());
    }

    @Transactional(readOnly = true)
    public boolean matriculeExists(String matricule) {
        return matricule != null && userRepository.existsByMatricule(matricule);
    }

    public UserDto create(InternalUserRequest r) {
        String email = cleanEmail(r.email());
        if (userRepository.existsByEmail(email)) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Un compte avec cette adresse email existe déjà");
        }
        if (r.password() == null || r.password().isBlank()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Le mot de passe est requis");
        }
        if (r.role() == null) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Le rôle est requis");
        }
        User caller = caller();
        if (isCampusAdmin(caller)) {
            // Un admin de campus ne cree que des etudiants / professeurs, dans son propre campus
            if (r.role() != Role.STUDENT && r.role() != Role.PROFESSOR) {
                throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Un administrateur de campus ne peut créer que des étudiants et des professeurs.");
            }
            requireOwnCampus(caller, r.campus());
        }
        if (r.role() == Role.CAMPUS_ADMIN) {
            requireRealCampus(r.campus());
        }
        User user = new User();
        user.setEmail(email);
        user.setPasswordHash(passwordEncoder.encode(r.password()));
        apply(user, r);
        return authService.toDto(userRepository.saveAndFlush(user));
    }

    public UserDto update(UUID id, InternalUserRequest r) {
        return authService.toDto(userRepository.saveAndFlush(applyUpdate(findInScope(id), r)));
    }

    /** Tout ou rien : une seule transaction pour tous les éléments. */
    public List<UserDto> updateBatch(List<InternalBatchItem> items) {
        List<User> saved = new java.util.ArrayList<>();
        for (InternalBatchItem item : items) {
            saved.add(userRepository.save(applyUpdate(findInScope(item.id()), item.user())));
        }
        userRepository.flush();
        return saved.stream().map(authService::toDto).toList();
    }

    public void delete(UUID id) {
        User user = findInScope(id);
        if (user.getRole() == Role.ADMIN) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Un compte administrateur ne peut pas être supprimé.");
        }
        userRepository.delete(user);
        userRepository.flush();
    }

    // ------------------------------------------------------------------

    private User applyUpdate(User user, InternalUserRequest r) {
        // L'email ne change jamais ici (comme avant) ; seul le mot de passe est modifié s'il est fourni
        if (r.password() != null && !r.password().isBlank()) {
            user.setPasswordHash(passwordEncoder.encode(r.password()));
        }
        if (r.role() != null && r.role() != user.getRole()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Le rôle d'un compte ne peut pas être modifié par cette opération.");
        }
        User caller = caller();
        if (isCampusAdmin(caller)) {
            // Il ne peut pas deplacer un compte vers un autre campus
            requireOwnCampus(caller, r.campus());
        }
        if (user.getRole() == Role.CAMPUS_ADMIN) {
            requireRealCampus(r.campus());
        }
        apply(user, r);
        return user;
    }

    private void apply(User user, InternalUserRequest r) {
        user.setFirstName(r.firstName());
        user.setLastName(r.lastName());
        if (user.getRole() == null) {
            user.setRole(r.role());
        }
        user.setSexe(r.sexe());
        user.setCampus(r.campus());
        user.setMatricule(r.matricule());
        user.setFiliere(r.filiere());
        user.setNiveau(r.niveau());
        user.setGroupe(r.groupe());
        user.setMatiere(r.matiere());
        user.setGroupes(r.groupes() == null ? new LinkedHashSet<>() : new LinkedHashSet<>(r.groupes()));
        user.setAvatarUrl(r.avatarUrl());
        user.setBio(r.bio());
        user.setPhone(r.phone());
        user.setEnseignements(r.enseignements());
    }

    private String cleanEmail(String email) {
        String clean = email == null ? "" : email.trim().toLowerCase();
        if (!clean.endsWith(AuthService.REQUIRED_EMAIL_DOMAIN)) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST,
                    "L'adresse email doit obligatoirement se terminer par " + AuthService.REQUIRED_EMAIL_DOMAIN);
        }
        return clean;
    }

    // ------------------------------------------------------------------ portee (campus)

    /** Compte authentifie de la requete en cours (pose par JwtAuthFilter), ou null. */
    private static User caller() {
        Authentication auth = SecurityContextHolder.getContext().getAuthentication();
        return auth != null && auth.getPrincipal() instanceof User u ? u : null;
    }

    private static boolean isCampusAdmin(User caller) {
        return caller != null && caller.getRole() == Role.CAMPUS_ADMIN;
    }

    /** Un CAMPUS_ADMIN ne voit que les STUDENT / PROFESSOR de son campus ; les autres appelants voient tout. */
    private static boolean inScope(User caller, User target) {
        if (!isCampusAdmin(caller)) {
            return true;
        }
        return (target.getRole() == Role.STUDENT || target.getRole() == Role.PROFESSOR)
                && caller.getCampus() != null
                && caller.getCampus() != Campus.ALL
                && caller.getCampus() == target.getCampus();
    }

    private static void requireOwnCampus(User caller, Campus requested) {
        if (caller.getCampus() == null || caller.getCampus() == Campus.ALL || requested != caller.getCampus()) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Vous ne pouvez gérer que les comptes de votre campus.");
        }
    }

    private static void requireRealCampus(Campus campus) {
        if (campus == null || campus == Campus.ALL) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Un administrateur de campus doit être rattaché à un campus précis.");
        }
    }

    /** Hors portee = meme reponse que "inexistant" (404) : on ne revele pas l'existence de comptes d'autres campus. */
    private User findInScope(UUID id) {
        User user = find(id);
        if (!inScope(caller(), user)) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Utilisateur introuvable");
        }
        return user;
    }

    private User find(UUID id) {
        return userRepository.findById(id)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Utilisateur introuvable"));
    }
}
