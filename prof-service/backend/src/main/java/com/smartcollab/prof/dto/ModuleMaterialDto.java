package com.smartcollab.prof.dto;

import com.smartcollab.prof.model.MaterialKind;
import java.time.OffsetDateTime;
import java.util.UUID;

public record ModuleMaterialDto(UUID id, UUID professorId, String moduleName, MaterialKind kind,
        String title, String description, String pdfName, OffsetDateTime createdAt) {}
