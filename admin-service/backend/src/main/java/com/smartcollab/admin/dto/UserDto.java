package com.smartcollab.admin.dto;

import com.smartcollab.admin.model.Campus;
import com.smartcollab.admin.model.Role;
import java.time.OffsetDateTime;
import java.util.List;
import java.util.UUID;

public record UserDto(
    UUID id,
    String email,
    String firstName,
    String lastName,
    Role role,
    String sexe,
    Campus campus,
    String matricule,
    String filiere,
    String niveau,
    String groupe,
    String matiere,
    String avatarUrl,
    String studentIdentifier,
    String bio,
    String phone,
    OffsetDateTime createdAt,
    List<String> groupes,
    List<ProfessorAssignment> enseignements
) {}
