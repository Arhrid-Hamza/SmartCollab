package com.smartcollab.chat.model;

import jakarta.persistence.*;
import java.time.Instant;
import java.util.*;

@Entity
@Table(name = "pulse_polls")
public class PulsePoll {
    @Id @GeneratedValue(strategy = GenerationType.IDENTITY) public Long id;
    public String campus;
    public String question;
    public String author;
    public String authorId;
    @ElementCollection(fetch = FetchType.EAGER) @OrderColumn public List<String> options = new ArrayList<>();
    public Instant startAt;
    public Instant endAt;
    public String niveau;
    public String filiere;
    public String groupe;
    public String visibility; // VOTE, END, NEVER
}
