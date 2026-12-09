package com.smartcollab.auth.controller;

import com.smartcollab.auth.dto.StudentProfessorDto;
import com.smartcollab.auth.dto.UserDto;
import com.smartcollab.auth.model.User;
import com.smartcollab.auth.repository.UserRepository;
import com.smartcollab.auth.service.AuthService;
import com.smartcollab.auth.service.StudentProfessorService;
import java.util.List;

import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;

/** Utilisateur connecté (identité + rôle). Tout le reste de la gestion des comptes est dans admin-service. */
@RestController
@RequestMapping("/api/v1/users")
public class UserController {

    private final UserRepository userRepository;
    private final AuthService authService;
    private final StudentProfessorService studentProfessorService;

    public UserController(UserRepository userRepository, AuthService authService, StudentProfessorService studentProfessorService) {
        this.userRepository = userRepository;
        this.authService = authService;
        this.studentProfessorService = studentProfessorService;
    }

    @GetMapping("/me")
    public ResponseEntity<UserDto> getCurrentUser(@AuthenticationPrincipal User currentUser) {
        if (currentUser == null) {
            throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Not authenticated");
        }
        User refreshed = userRepository.findById(currentUser.getId()).orElse(currentUser);
        return ResponseEntity.ok(authService.toDto(refreshed));
    }

    /** Professeurs qui enseignent à l'étudiant connecté (même campus, niveau et groupe). */
    @GetMapping("/me/professors")
    @PreAuthorize("hasRole('STUDENT')")
    public List<StudentProfessorDto> myProfessors(@AuthenticationPrincipal User currentUser) {
        User student = userRepository.findById(currentUser.getId()).orElse(currentUser);
        return studentProfessorService.forStudent(student);
    }
}
