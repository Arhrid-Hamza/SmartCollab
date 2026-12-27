package com.smartcollab.chat.model;

import jakarta.persistence.*;

/** La contrainte unique interdit de voter deux fois, même avec deux requêtes simultanées. */
@Entity
@Table(name = "pulse_votes", uniqueConstraints = @UniqueConstraint(columnNames = {"poll_id", "voter"}))
public class PulseVote {
    @Id @GeneratedValue(strategy = GenerationType.IDENTITY) public Long id;
    @Column(name = "poll_id") public Long pollId;
    public String voter;
    public int choice;
}
