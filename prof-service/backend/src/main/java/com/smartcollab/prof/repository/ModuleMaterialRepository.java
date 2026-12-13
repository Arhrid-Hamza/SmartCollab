package com.smartcollab.prof.repository;

import com.smartcollab.prof.model.ModuleMaterial;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;

public interface ModuleMaterialRepository extends JpaRepository<ModuleMaterial, UUID> {
    List<ModuleMaterial> findByProfessorIdAndModuleNameIgnoreCaseOrderByCreatedAtDesc(UUID professorId, String moduleName);
    Optional<ModuleMaterial> findByIdAndProfessorId(UUID id, UUID professorId);
}
