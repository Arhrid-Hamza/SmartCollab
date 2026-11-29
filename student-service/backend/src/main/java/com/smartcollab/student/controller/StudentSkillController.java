package com.smartcollab.student.controller;

import com.smartcollab.student.dto.UserSkillDto;
import com.smartcollab.student.dto.UserSkillRequest;
import com.smartcollab.student.model.Skill;
import com.smartcollab.student.model.UserSkill;
import com.smartcollab.student.model.UserSkillId;
import com.smartcollab.student.repository.SkillRepository;
import com.smartcollab.student.repository.UserSkillRepository;
import com.smartcollab.student.security.AuthenticatedUser;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

import java.math.BigDecimal;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Set;
import java.util.UUID;

/** Compétences des étudiants (table user_skills de student_db). userId = id du compte dans auth_db (claim "userId" du JWT). */
@RestController
@RequestMapping("/api/v1/students")
public class StudentSkillController {

    private static final int MIN_LEVEL = 1;
    private static final int MAX_LEVEL = 5;

    private final UserSkillRepository userSkillRepository;
    private final SkillRepository skillRepository;

    public StudentSkillController(UserSkillRepository userSkillRepository, SkillRepository skillRepository) {
        this.userSkillRepository = userSkillRepository;
        this.skillRepository = skillRepository;
    }

    @GetMapping("/me/skills")
    @Transactional(readOnly = true)
    public List<UserSkillDto> mySkills(@AuthenticationPrincipal AuthenticatedUser me) {
        return skillsOf(me.userId());
    }

    @GetMapping("/{userId}/skills")
    @Transactional(readOnly = true)
    public List<UserSkillDto> skillsOfUser(@PathVariable UUID userId) {
        return skillsOf(userId);
    }

    /** Remplace toute la liste de compétences de l'étudiant connecté. */
    @PutMapping("/me/skills")
    @PreAuthorize("hasRole('STUDENT')")
    @Transactional
    public List<UserSkillDto> replaceMySkills(@AuthenticationPrincipal AuthenticatedUser me, @RequestBody List<UserSkillRequest> requests) {
        Set<UUID> seen = new HashSet<>();
        List<UserSkill> toSave = new ArrayList<>();
        for (UserSkillRequest r : requests) {
            if (r.skillId() == null || !seen.add(r.skillId())) {
                throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Compétence manquante ou en double.");
            }
            if (r.proficiencyLevel() == null || r.proficiencyLevel() < MIN_LEVEL || r.proficiencyLevel() > MAX_LEVEL) {
                throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Le niveau doit être compris entre " + MIN_LEVEL + " et " + MAX_LEVEL + ".");
            }
            Skill skill = skillRepository.findById(r.skillId())
                    .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Compétence introuvable."));
            BigDecimal years = r.yearsOfExperience() == null ? BigDecimal.ZERO : r.yearsOfExperience();
            toSave.add(new UserSkill(me.userId(), skill, r.proficiencyLevel(), years));
        }
        userSkillRepository.deleteByIdUserId(me.userId());
        userSkillRepository.flush();
        userSkillRepository.saveAll(toSave);
        return skillsOf(me.userId());
    }

    @DeleteMapping("/me/skills/{skillId}")
    @PreAuthorize("hasRole('STUDENT')")
    @Transactional
    public ResponseEntity<Void> removeMySkill(@AuthenticationPrincipal AuthenticatedUser me, @PathVariable UUID skillId) {
        userSkillRepository.deleteById(new UserSkillId(me.userId(), skillId));
        return ResponseEntity.noContent().build();
    }

    private List<UserSkillDto> skillsOf(UUID userId) {
        return userSkillRepository.findByIdUserId(userId).stream()
                .map(us -> new UserSkillDto(
                        us.getSkill().getId(),
                        us.getSkill().getName(),
                        us.getSkill().getCategory(),
                        us.getProficiencyLevel(),
                        us.getYearsOfExperience()))
                .toList();
    }
}
