package com.careloop.backend.task.controller;

import com.careloop.backend.task.dto.CreateTaskRequest;
import com.careloop.backend.task.dto.TaskDto;
import com.careloop.backend.task.model.TaskStatus;
import com.careloop.backend.task.service.TaskService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.core.userdetails.UserDetails;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.UUID;

@RestController
@RequestMapping("/api/v1/tasks")
@RequiredArgsConstructor
@Tag(name = "Tasks", description = "Staff care-continuity task list and resolution")
public class TaskController {

    private final TaskService taskService;

    @GetMapping
    @PreAuthorize("hasAnyRole('ADMIN', 'DOCTOR', 'PHARMACIST')")
    @Operation(summary = "List staff tasks (Reception/Admin and clinical staff)")
    public ResponseEntity<List<TaskDto>> listTasks(@RequestParam(required = false) TaskStatus status) {
        return ResponseEntity.ok(taskService.listTasks(status));
    }

    @PostMapping
    @PreAuthorize("hasAnyRole('ADMIN', 'DOCTOR', 'PHARMACIST')")
    @Operation(summary = "Create a care-continuity staff task")
    public ResponseEntity<TaskDto> createTask(
            @AuthenticationPrincipal UserDetails userDetails,
            @Valid @RequestBody CreateTaskRequest request,
            HttpServletRequest httpRequest) {
        return ResponseEntity.ok(taskService.createManualTask(userDetails.getUsername(), request, httpRequest.getRemoteAddr()));
    }

    @PatchMapping("/{id}/complete")
    @PreAuthorize("hasAnyRole('ADMIN', 'DOCTOR', 'PHARMACIST')")
    @Operation(summary = "Mark a staff task as DONE")
    public ResponseEntity<TaskDto> completeTask(
            @AuthenticationPrincipal UserDetails userDetails,
            @PathVariable UUID id,
            HttpServletRequest httpRequest) {
        return ResponseEntity.ok(taskService.completeTask(userDetails.getUsername(), id, httpRequest.getRemoteAddr()));
    }
}
