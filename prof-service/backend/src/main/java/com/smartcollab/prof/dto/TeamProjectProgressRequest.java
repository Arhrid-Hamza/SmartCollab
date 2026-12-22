package com.smartcollab.prof.dto;

/** Aggregate project-team state reported by student-service. */
public record TeamProjectProgressRequest(int activeTeams, int completedTeams) {}
