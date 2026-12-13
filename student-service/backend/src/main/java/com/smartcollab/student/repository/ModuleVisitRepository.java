package com.smartcollab.student.repository;

import com.smartcollab.student.model.ModuleVisit;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface ModuleVisitRepository extends JpaRepository<ModuleVisit, UUID> {
    List<ModuleVisit> findByUserId(UUID userId);
    Optional<ModuleVisit> findByUserIdAndProfessorIdAndModule(UUID userId, UUID professorId, String module);
    void deleteByUserId(UUID userId);
}
