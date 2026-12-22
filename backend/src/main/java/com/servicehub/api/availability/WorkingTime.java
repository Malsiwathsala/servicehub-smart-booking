package com.servicehub.api.availability;

import java.time.*;
import java.time.zone.ZoneOffsetTransition;
import java.util.ArrayList;
import java.util.List;

/** Maps local working periods to continuous instant ranges, including clock changes. */
final class WorkingTime {
    private WorkingTime() {}

    record Range(Instant start, Instant end) {
        boolean contains(Instant from, Instant to) {
            return !from.isBefore(start) && !to.isAfter(end);
        }
        boolean overlaps(Instant from, Instant to) {
            return start.isBefore(to) && end.isAfter(from);
        }
    }

    static List<Range> ranges(LocalDate day, AvailabilityStore.Period period, ZoneId zone) {
        LocalDateTime start = day.atStartOfDay().plusMinutes(period.start());
        LocalDateTime end = day.atStartOfDay().plusMinutes(period.end());
        Instant cursor = day.atStartOfDay(zone).toInstant();
        Instant dayEnd = day.plusDays(1).atStartOfDay(zone).toInstant();
        var rules = zone.getRules();
        List<Range> ranges = new ArrayList<>();
        while (cursor.isBefore(dayEnd)) {
            ZoneOffset offset = rules.getOffset(cursor);
            ZoneOffsetTransition next = rules.nextTransition(cursor);
            Instant segmentEnd = next != null && next.getInstant().isBefore(dayEnd) ? next.getInstant() : dayEnd;
            Instant from = later(cursor, start.toInstant(offset));
            Instant to = earlier(segmentEnd, end.toInstant(offset));
            if (from.isBefore(to)) {
                if (!ranges.isEmpty() && ranges.getLast().end().equals(from)) {
                    ranges.set(ranges.size() - 1, new Range(ranges.getLast().start(), to));
                } else {
                    ranges.add(new Range(from, to));
                }
            }
            cursor = segmentEnd;
        }
        return ranges;
    }

    static boolean fits(AvailabilityStore.Schedule schedule, Instant start, Instant end) {
        LocalDate day = start.atZone(schedule.zone()).toLocalDate();
        return schedule.periods().stream().filter(period -> period.day() == day.getDayOfWeek())
                .anyMatch(period -> ranges(day, period, schedule.zone()).stream().anyMatch(range -> range.contains(start, end)));
    }

    private static Instant later(Instant a, Instant b) { return a.isAfter(b) ? a : b; }
    private static Instant earlier(Instant a, Instant b) { return a.isBefore(b) ? a : b; }
}
