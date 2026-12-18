import { describe, expect, it } from 'vitest';
import { zonedToUtc } from '@/lib/zoned';
import type { AgendaItem } from '@/types/domain';
import { buildTimeline } from './timeline';

const TZ = 'America/Sao_Paulo';
const at = (time: string) => zonedToUtc('2026-11-03', time, TZ).toISOString();
const item = (
  id: string,
  from: string,
  to: string,
  kind: AgendaItem['kind'] = 'event',
): AgendaItem => ({
  id,
  title: id,
  kind,
  allDay: false,
  plannedStart: at(from),
  plannedEnd: at(to),
});

describe('buildTimeline', () => {
  it('janela 7h–23h, blocos nas horas locais e estado de agora', () => {
    const m = buildTimeline(
      [item('reuniao', '10:00', '11:00'), item('estudo', '16:00', '17:30', 'study')],
      new Date(at('16:05')),
      TZ,
    );
    expect([m.fromHour, m.toHour]).toEqual([7, 23]);
    expect(m.blocks.map((b) => [b.id, b.from, b.to, b.past, b.current])).toEqual([
      ['reuniao', 10, 11, true, false],
      ['estudo', 16, 17.5, false, true],
    ]);
    expect(m.nowHour).toBeCloseTo(16 + 5 / 60);
    // Livre: das 16:05 às 23:00 menos o estudo até 17:30 → 5 h 30.
    expect(m.freeMinutes).toBe(330);
  });

  it('amplia a janela e ignora itens de dia inteiro', () => {
    const m = buildTimeline(
      [item('cedo', '05:30', '06:30'), { ...item('dia', '00:00', '23:59'), allDay: true }],
      new Date(at('04:00')),
      TZ,
    );
    expect(m.fromHour).toBe(5);
    expect(m.blocks).toHaveLength(1);
    expect(m.nowHour).toBeNull();
  });
});
