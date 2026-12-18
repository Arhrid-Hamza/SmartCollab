package com.smartcollab.student.model;

import java.io.Serializable;
import java.util.Objects;
import java.util.UUID;

/** Clé primaire composite de team_tasks : groupe + étudiant + intitulé de la tâche. */
public class TeamTaskId implements Serializable {
    private UUID teamId;
    private UUID userId;
    private String title;

    public TeamTaskId() {
    }

    public TeamTaskId(UUID teamId, UUID userId, String title) {
        this.teamId = teamId;
        this.userId = userId;
        this.title = title;
    }

    @Override
    public boolean equals(Object o) {
        if (this == o) return true;
        if (!(o instanceof TeamTaskId other)) return false;
        return Objects.equals(teamId, other.teamId) && Objects.equals(userId, other.userId) && Objects.equals(title, other.title);
    }

    @Override
    public int hashCode() {
        return Objects.hash(teamId, userId, title);
    }
}
