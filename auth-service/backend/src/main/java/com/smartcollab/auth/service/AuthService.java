package com.smartcollab.auth.service;

import com.smartcollab.auth.dto.AuthRequest;
import com.smartcollab.auth.dto.AuthResponse;
import com.smartcollab.auth.dto.RegisterRequest;
import com.smartcollab.auth.dto.UserDto;
import com.smartcollab.auth.model.Role;
import com.smartcollab.auth.model.User;
import com.smartcollab.auth.repository.UserRepository;
import com.smartcollab.auth.security.JwtService;
import org.springframework.http.HttpStatus;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import java.util.List;

/**
 * auth-service = authentification uniquement : inscription, connexion, émission du JWT (avec le rôle).
 * La gestion des comptes par l'administrateur passe par {@link UserAccountService} (appelé par admin-service).
 */
@Service
@Transactional
public class AuthService {

    static final String REQUIRED_EMAIL_DOMAIN = "@emsi-edu.ma";

    private final UserRepository userRepository;
    private final PasswordEncoder passwordEncoder;
    private final JwtService jwtService;

    public AuthService(UserRepository userRepository, PasswordEncoder passwordEncoder, JwtService jwtService) {
        this.userRepository = userRepository;
        this.passwordEncoder = passwordEncoder;
        this.jwtService = jwtService;
    }

    public AuthResponse register(RegisterRequest request) {
        // Un compte ADMIN / CAMPUS_ADMIN ne peut jamais être créé en libre-service
        if (request.role() == Role.ADMIN || request.role() == Role.CAMPUS_ADMIN) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "La création d'un compte administrateur n'est pas autorisée.");
        }

        String cleanEmail = request.email() != null ? request.email().trim().toLowerCase() : "";
        if (!cleanEmail.endsWith(REQUIRED_EMAIL_DOMAIN)) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "L'adresse email doit obligatoirement se terminer par " + REQUIRED_EMAIL_DOMAIN);
        }

        if (userRepository.existsByEmail(cleanEmail)) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Email is already registered");
        }

        String matricule = request.matricule() != null && !request.matricule().isBlank() ? request.matricule() : request.studentIdentifier();

        User user = new User(
                cleanEmail,
                passwordEncoder.encode(request.password()),
                request.firstName(),
                request.lastName(),
                request.role(),
                request.campus()
        );
        user.setSexe(request.sexe());
        user.setMatricule(matricule);
        user.setFiliere(request.filiere());
        user.setNiveau(request.niveau());
        user.setGroupe(request.groupe());
        user.setMatiere(request.matiere());
        user.setAvatarUrl(request.avatarUrl());
        user.setBio(request.bio());
        user.setPhone(request.phone());

        User savedUser = userRepository.save(user);
        String token = jwtService.generateToken(savedUser);
        return new AuthResponse(token, toDto(savedUser));
    }

    public AuthResponse login(AuthRequest request) {
        String cleanEmail = request.email() != null ? request.email().trim().toLowerCase() : "";
        if (!cleanEmail.endsWith(REQUIRED_EMAIL_DOMAIN)) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "L'adresse email doit obligatoirement se terminer par " + REQUIRED_EMAIL_DOMAIN);
        }

        User user = userRepository.findByEmail(cleanEmail)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Invalid email or password"));

        if (!passwordEncoder.matches(request.password(), user.getPasswordHash())) {
            throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Invalid email or password");
        }

        String token = jwtService.generateToken(user);
        return new AuthResponse(token, toDto(user));
    }

    public List<UserDto> getUsersByRole(Role role) {
        return userRepository.findByRole(role).stream().map(this::toDto).toList();
    }

    public List<UserDto> getAllUsers() {
        return userRepository.findAll().stream().map(this::toDto).toList();
    }

    public UserDto toDto(User user) {
        return new UserDto(
                user.getId(),
                user.getEmail(),
                user.getFirstName(),
                user.getLastName(),
                user.getRole(),
                user.getSexe(),
                user.getCampus(),
                user.getMatricule(),
                user.getFiliere(),
                user.getNiveau(),
                user.getGroupe(),
                user.getMatiere(),
                user.getAvatarUrl(),
                user.getStudentIdentifier(),
                user.getBio(),
                user.getPhone(),
                user.getCreatedAt(),
                user.getGroupes().stream().sorted().toList(),
                user.getEnseignements() == null ? List.of() : List.copyOf(user.getEnseignements())
        );
    }
}
