package com.smartcollab.student.model;

import java.io.Serializable;
import java.util.Objects;
import java.util.UUID;

public class TeamMilestoneProgressId implements Serializable {
    private UUID teamId;
    private UUID milestoneId;

    public TeamMilestoneProgressId() {}

    public TeamMilestoneProgressId(UUID teamId, UUID milestoneId) {
        this.teamId = teamId;
        this.milestoneId = milestoneId;
    }

    @Override
    public boolean equals(Object o) {
        if (this == o) return true;
        if (!(o instanceof TeamMilestoneProgressId that)) return false;
        return Objects.equals(teamId, that.teamId) && Objects.equals(milestoneId, that.milestoneId);
    }

    @Override
    public int hashCode() {
        return Objects.hash(teamId, milestoneId);
    }
}
