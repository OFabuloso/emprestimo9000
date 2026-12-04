import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  parseMoney, parseDecimal, money, addMonths, addDays, diffDays, weekday,
  fmtDate, isISODate, esc, relDays, today,
} from '../js/format.js';

test('parseMoney entende os formatos comuns', () => {
  assert.equal(parseMoney('1.234,56'), 123456);
  assert.equal(parseMoney('1234,56'), 123456);
  assert.equal(parseMoney('1234.56'), 123456);
  assert.equal(parseMoney('1,234.56'), 123456);
  assert.equal(parseMoney('R$ 50'), 5000);
  assert.equal(parseMoney('1.000'), 100000);
  assert.equal(parseMoney('1.000.000'), 100000000);
  assert.equal(parseMoney('12.5'), 1250);
  assert.equal(parseMoney('0,1'), 10);
  assert.ok(Number.isNaN(parseMoney('')));
  assert.ok(Number.isNaN(parseMoney('abc')));
});

test('parseDecimal aceita vírgula', () => {
  assert.equal(parseDecimal('2,5'), 2.5);
  assert.equal(parseDecimal('10'), 10);
  assert.equal(parseDecimal('0,33'), 0.33);
});

test('money formata em reais', () => {
  assert.equal(money(123456).replace(/\s/g, ' '), 'R$ 1.234,56');
});

test('addMonths mantém o dia ou usa o último dia do mês', () => {
  assert.equal(addMonths('2026-01-31', 1), '2026-02-28');
  assert.equal(addMonths('2028-01-31', 1), '2028-02-29');
  assert.equal(addMonths('2026-11-15', 2), '2027-01-15');
  assert.equal(addMonths('2026-03-10', -3), '2025-12-10');
});

test('contas de dias', () => {
  assert.equal(addDays('2026-12-31', 1), '2027-01-01');
  assert.equal(diffDays('2026-12-01', '2026-12-03'), 2);
  assert.equal(diffDays('2026-03-01', '2026-02-27'), -2);
  assert.equal(weekday('2026-12-06'), 0); // domingo
});

test('datas: formato e validação', () => {
  assert.equal(fmtDate('2026-12-03'), '03/12/2026');
  assert.ok(isISODate('2026-02-28'));
  assert.ok(!isISODate('2026-02-30'));
  assert.ok(!isISODate('03/12/2026'));
  assert.equal(today(new Date(2026, 11, 3, 23, 50)), '2026-12-03');
});

test('relDays', () => {
  assert.equal(relDays('2026-12-03', '2026-12-03'), 'hoje');
  assert.equal(relDays('2026-12-01', '2026-12-03'), 'há 2 dias');
  assert.equal(relDays('2026-12-04', '2026-12-03'), 'amanhã');
});

test('esc impede HTML', () => {
  assert.equal(esc('<img src=x onerror="alert(1)">'), '&lt;img src=x onerror=&quot;alert(1)&quot;&gt;');
});
