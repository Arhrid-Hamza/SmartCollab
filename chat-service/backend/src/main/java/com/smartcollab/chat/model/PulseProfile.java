package com.smartcollab.chat.model;

import jakarta.persistence.*;

@Entity
@Table(name = "pulse_profiles")
public class PulseProfile {
    @Id public String userId;
    public String name;
    @Column(columnDefinition = "MEDIUMTEXT") public String avatarUrl;
}
