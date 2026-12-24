package com.servicehub.api.catalog;

import jakarta.persistence.LockModeType;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;

interface ServiceCategoryRepository extends JpaRepository<ServiceCategory, UUID> {
    Page<ServiceCategory> findByActiveTrue(Pageable pageable);

    @Query("""
            select c from ServiceCategory c
            where (:active is null or c.active = :active)
              and (locate(:q, lower(c.name)) > 0 or locate(:q, c.slug) > 0)
            """)
    Page<ServiceCategory> search(String q, Boolean active, Pageable pageable);

    Optional<ServiceCategory> findBySlug(String slug);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select c from ServiceCategory c where c.id = :id")
    Optional<ServiceCategory> lockById(UUID id);
}
