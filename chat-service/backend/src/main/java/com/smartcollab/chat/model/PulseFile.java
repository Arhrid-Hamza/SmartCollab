package com.smartcollab.chat.model;

import jakarta.persistence.*;

@Entity
@Table(name = "pulse_files")
public class PulseFile {
    @Id public Long postId;
    public String name;
    public String type;
    @Column(columnDefinition = "LONGBLOB") public byte[] data;
}
