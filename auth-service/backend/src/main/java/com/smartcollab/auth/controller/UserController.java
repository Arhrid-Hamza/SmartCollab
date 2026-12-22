package com.smartcollab.auth.controller;

import com.smartcollab.auth.dto.ClassmateDto;
import com.smartcollab.auth.dto.CampusStudentDto;
import com.smartcollab.auth.dto.StudentProfessorDto;
import com.smartcollab.auth.dto.StudentOptionDto;
import com.smartcollab.auth.dto.UserDto;
import com.smartcollab.auth.model.Role;
import com.smartcollab.auth.model.Campus;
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
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;
import java.util.UUID;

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

    /** Camarades de l'étudiant connecté : même campus, même niveau et même groupe (lui-même exclu). */
    @GetMapping("/me/classmates")
    @PreAuthorize("hasRole('STUDENT')")
    public List<ClassmateDto> myClassmates(@AuthenticationPrincipal User currentUser) {
        User me = userRepository.findById(currentUser.getId()).orElse(currentUser);
        return userRepository.findByRole(Role.STUDENT).stream()
                .filter(other -> !other.getId().equals(me.getId()))
                .filter(other -> other.getCampus() != null && other.getCampus() == me.getCampus())
                .filter(other -> sameText(other.getGroupe(), me.getGroupe()))
                .filter(other -> sameText(other.getNiveau(), me.getNiveau()))
                .sorted(java.util.Comparator
                        .comparing((User u) -> nullToEmpty(u.getLastName()).toLowerCase())
                        .thenComparing(u -> nullToEmpty(u.getFirstName()).toLowerCase()))
                .map(other -> new ClassmateDto(other.getId(), other.getFirstName(), other.getLastName(), other.getStudentIdentifier(), other.getAvatarUrl()))
                .toList();
    }

    private static boolean sameText(String a, String b) {
        return a != null && b != null && a.trim().equalsIgnoreCase(b.trim());
    }

    private static String nullToEmpty(String value) {
        return value == null ? "" : value;
    }

    @GetMapping("/students")
    @PreAuthorize("hasAnyRole('PROFESSOR', 'ADMIN', 'CAMPUS_ADMIN', 'STUDENT')")
    public List<StudentOptionDto> getStudents(@AuthenticationPrincipal User currentUser) {
        Campus campus = currentUser.getCampus();
        return userRepository.findByRole(Role.STUDENT).stream()
                .filter(student -> currentUser.getRole() == Role.ADMIN || campus == Campus.ALL || student.getCampus() == campus)
                .map(student -> new StudentOptionDto(student.getId(), student.getFirstName(), student.getLastName(), student.getStudentIdentifier()))
                .toList();
    }

    /** Students taught by the connected professor (same campus + matching niveau/groupe). */
    @GetMapping("/me/students")
    @PreAuthorize("hasRole('PROFESSOR')")
    public List<CampusStudentDto> myStudents(@AuthenticationPrincipal User professor) {
        User refreshed = userRepository.findById(professor.getId()).orElse(professor);
        return studentProfessorService.studentsForProfessor(refreshed).stream()
                .map(student -> new CampusStudentDto(student.getId(), student.getFirstName(), student.getLastName(),
                        student.getEmail(), student.getStudentIdentifier(), student.getFiliere(), student.getNiveau(),
                        student.getGroupe(), student.getAvatarUrl()))
                .toList();
    }

    /** Students visible to a professor are restricted to the professor's campus. */
    @GetMapping("/students/campus")
    @PreAuthorize("hasRole('PROFESSOR')")
    public List<CampusStudentDto> getCampusStudents(@AuthenticationPrincipal User professor) {
        Campus campus = professor.getCampus();
        if (campus == null || campus == Campus.ALL) return List.of();
        return userRepository.findByRole(Role.STUDENT).stream()
                .filter(student -> student.getCampus() == campus)
                .sorted(java.util.Comparator.comparing((User student) -> student.getLastName().toLowerCase())
                        .thenComparing(student -> student.getFirstName().toLowerCase()))
                .map(student -> new CampusStudentDto(student.getId(), student.getFirstName(), student.getLastName(),
                        student.getEmail(), student.getStudentIdentifier(), student.getFiliere(), student.getNiveau(),
                        student.getGroupe(), student.getAvatarUrl()))
                .toList();
    }

    @GetMapping("/{id}")
    @PreAuthorize("hasAnyRole('PROFESSOR', 'ADMIN', 'CAMPUS_ADMIN') or #id == authentication.principal.id")
    public ResponseEntity<UserDto> getUser(@PathVariable UUID id) {
        User found = userRepository.findById(id).orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Utilisateur introuvable."));
        return ResponseEntity.ok(authService.toDto(found));
    }
}
