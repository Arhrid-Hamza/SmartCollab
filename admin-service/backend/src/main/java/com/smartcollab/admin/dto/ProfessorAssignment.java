package com.smartcollab.admin.dto;

import java.util.List;

/** Affectation d'un professeur pour un niveau donné : liste des groupes et matières enseignées. */
public record ProfessorAssignment(
    String niveau,
    List<String> groupes,
    List<String> matieres
) {}
