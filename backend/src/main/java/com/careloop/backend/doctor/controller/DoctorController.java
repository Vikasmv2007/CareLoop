package com.careloop.backend.doctor.controller;

import com.careloop.backend.doctor.dto.DoctorDto;
import com.careloop.backend.doctor.service.DoctorService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;
import java.util.UUID;

@RestController
@RequestMapping("/api/v1/doctors")
@RequiredArgsConstructor
@Tag(name = "Doctors", description = "Hospital doctor directory endpoints")
public class DoctorController {

    private final DoctorService doctorService;

    @GetMapping
    @Operation(summary = "List all registered doctors")
    public ResponseEntity<List<DoctorDto>> listDoctors() {
        return ResponseEntity.ok(doctorService.listDoctors());
    }

    @GetMapping("/{id}")
    @Operation(summary = "Get a doctor profile by ID")
    public ResponseEntity<DoctorDto> getDoctor(@PathVariable UUID id) {
        return ResponseEntity.ok(doctorService.getDoctor(id));
    }
}
