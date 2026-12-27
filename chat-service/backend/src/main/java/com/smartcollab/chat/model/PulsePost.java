package com.smartcollab.chat.model;

import jakarta.persistence.*;
import java.time.Instant;
import java.util.*;

@Entity
@Table(name = "pulse_posts")
public class PulsePost {
    @Id @GeneratedValue(strategy = GenerationType.IDENTITY) public Long id;
    public String campus;
    public String author;
    public String authorId;
    public String fileName;
    public Integer edits;
    public String title; // idées seulement
    public String category;
    public String status; // null = publication, sinon état de l'idée
    @Column(length = 4000) public String content;
    public Instant createdAt = Instant.now();
    @ElementCollection(fetch = FetchType.EAGER) public Set<String> likes = new HashSet<>();
    @ElementCollection(fetch = FetchType.EAGER) public Set<Comment> comments = new HashSet<>();

    @Embeddable
    public static class Comment {
        public String author;
        public String authorId;
        public Integer edits;
        @Column(length = 1000) public String content;
        public Instant createdAt;
    }
}
