package com.smartcollab.student.dto;

import java.util.List;
import java.util.UUID;

/** memberIds : les camarades choisis (l'étudiant connecté est ajouté automatiquement). */
public record ProjectTeamRequest(String name, UUID leaderId, List<UUID> memberIds) {}
