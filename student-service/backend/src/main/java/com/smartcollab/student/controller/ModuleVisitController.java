package com.smartcollab.student.controller;

import com.smartcollab.student.dto.ModuleVisitDto;
import com.smartcollab.student.dto.ModuleVisitRequest;
import com.smartcollab.student.model.ModuleVisit;
import com.smartcollab.student.repository.ModuleVisitRepository;
import com.smartcollab.student.security.AuthenticatedUser;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

import java.util.List;

/** Dernière ouverture des cartes (professeur + module) par l'étudiant connecté. */
@RestController
@RequestMapping("/api/v1/students/me/visits")
@PreAuthorize("hasRole('STUDENT')")
public class ModuleVisitController {

    private final ModuleVisitRepository visits;

    public ModuleVisitController(ModuleVisitRepository visits) {
        this.visits = visits;
    }

    @GetMapping
    @Transactional(readOnly = true)
    public List<ModuleVisitDto> mine(@AuthenticationPrincipal AuthenticatedUser me) {
        return visits.findByUserId(me.userId()).stream().map(this::toDto).toList();
    }

    /** Enregistre "j'ouvre cette carte maintenant" (crée ou met à jour la date). */
    @PostMapping
    @Transactional
    public ModuleVisitDto visit(@AuthenticationPrincipal AuthenticatedUser me, @RequestBody ModuleVisitRequest request) {
        String module = request.module() == null ? "" : request.module().trim();
        if (request.professorId() == null || module.isEmpty() || module.length() > 200) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Professeur et module requis.");
        }
        ModuleVisit visit = visits.findByUserIdAndProfessorIdAndModule(me.userId(), request.professorId(), module)
                .orElseGet(() -> new ModuleVisit(me.userId(), request.professorId(), module));
        visit.touch();
        return toDto(visits.save(visit));
    }

    private ModuleVisitDto toDto(ModuleVisit v) {
        return new ModuleVisitDto(v.getProfessorId(), v.getModule(), v.getLastVisitedAt());
    }
}
