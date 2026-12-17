package com.smartcollab.student.controller;

import com.smartcollab.student.repository.ModuleVisitRepository;
import com.smartcollab.student.repository.UserSkillRepository;
import com.smartcollab.student.service.ProjectTeamService;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.UUID;

/** Appelé par admin-service quand un étudiant est supprimé (JWT ADMIN ou CAMPUS_ADMIN transmis). */
@RestController
@RequestMapping("/api/v1/internal/students")
@PreAuthorize("hasAnyRole('ADMIN', 'CAMPUS_ADMIN')")
public class InternalStudentController {

    private final UserSkillRepository userSkillRepository;
    private final ModuleVisitRepository moduleVisitRepository;
    private final ProjectTeamService projectTeamService;

    public InternalStudentController(UserSkillRepository userSkillRepository, ModuleVisitRepository moduleVisitRepository,
                                     ProjectTeamService projectTeamService) {
        this.userSkillRepository = userSkillRepository;
        this.moduleVisitRepository = moduleVisitRepository;
        this.projectTeamService = projectTeamService;
    }

    @DeleteMapping("/{userId}/skills")
    @Transactional
    public ResponseEntity<Void> purge(@PathVariable UUID userId) {
        userSkillRepository.deleteByIdUserId(userId);
        moduleVisitRepository.deleteByUserId(userId); // dernières visites des cartes
        projectTeamService.removeStudent(userId);     // groupes de projets
        return ResponseEntity.noContent().build();
    }
}
