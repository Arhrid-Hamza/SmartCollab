package com.smartcollab.student.controller;

import com.smartcollab.student.repository.UserSkillRepository;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.UUID;

/** Appelé par admin-service quand un étudiant est supprimé (JWT ADMIN transmis). */
@RestController
@RequestMapping("/api/v1/internal/students")
@PreAuthorize("hasRole('ADMIN')")
public class InternalStudentController {

    private final UserSkillRepository userSkillRepository;

    public InternalStudentController(UserSkillRepository userSkillRepository) {
        this.userSkillRepository = userSkillRepository;
    }

    @DeleteMapping("/{userId}/skills")
    @Transactional
    public ResponseEntity<Void> purge(@PathVariable UUID userId) {
        userSkillRepository.deleteByIdUserId(userId);
        return ResponseEntity.noContent().build();
    }
}
