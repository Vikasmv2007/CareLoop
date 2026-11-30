package com.careloop.backend.task.repository;

import com.careloop.backend.task.model.Task;
import com.careloop.backend.task.model.TaskStatus;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.UUID;

@Repository
public interface TaskRepository extends JpaRepository<Task, UUID> {
    List<Task> findAllByOrderByCreatedAtDesc();
    List<Task> findByStatusOrderByCreatedAtDesc(TaskStatus status);
    List<Task> findByPatientIdOrderByCreatedAtDesc(UUID patientId);
}
