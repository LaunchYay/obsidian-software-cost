import assert from 'node:assert/strict';
import { test } from 'node:test';
import { money, readAnswer, readBlock, together } from '../src/read';

test('one number for all, and one of its own', () => {
	assert.deepEqual(readBlock('people: 5\n- Calendly\n* Zoho Books: 1\n\n# later\n2. monday.com'), [
		{ tool: 'Calendly', people: 5 },
		{ tool: 'Zoho Books', people: 1 },
		{ tool: 'monday.com', people: 5 },
	]);
});

test('no number, or one that makes no sense', () => {
	assert.deepEqual(readBlock('Calendly'), [{ tool: 'Calendly', people: 1 }]);
	assert.deepEqual(readBlock('people: many\nCalendly: 0'), [{ tool: 'Calendly', people: 1 }]);
	assert.deepEqual(readBlock('people: 3\nCal.com\npeople: 8'), [{ tool: 'Cal.com', people: 8 }]);
	assert.deepEqual(readBlock('\n  \n'), []);
});

test('an answer with a price', () => {
	const a = readAnswer({ name: 'Calendly', page: 'https://skiptherest.com/tools/calendly', costs: { says: 'free', a_month: 0, currency: 'usd', plan: 'Free', seen_at: [{ page: 'https://calendly.com/pricing', seen: '2026-12-27' }] } }, '2026-12-30');
	assert.equal(a.month, 0);
	assert.equal(a.currency, 'USD');
	assert.equal(a.maker, 'https://calendly.com/pricing');
});

test('answers that are no price', () => {
	assert.deepEqual(readAnswer({ error: '\u201czoho\u201d is the name of more than one tool here: Bigin (bigin, in small-crm), Zoho Books (zoho-books, in invoices-and-books) and Zoho CRM (zoho-crm, in small-crm). Ask again.' }, 'd').choices, ['Bigin', 'Zoho Books', 'Zoho CRM']);
	assert.equal(readAnswer({ error: 'We don\u2019t have it' }, 'd').unknown, true);
	assert.equal(readAnswer({ name: 'X', costs: { says: 'not known' } }, 'd').says, undefined);
	assert.equal(readAnswer({ name: 'X', page: 'javascript:alert(1)', costs: null }, 'd').page, undefined);
	assert.equal(readAnswer([], 'd').month, undefined);
});

test('sums per currency, and what is not in them', () => {
	const { sums, missing } = together([{ asked: 'd', month: 60, currency: 'USD' }, { asked: 'd', month: 9.5, currency: 'EUR' }, { asked: 'd', month: 0, currency: 'USD' }, { asked: 'd', unknown: true }, undefined]);
	assert.deepEqual(sums, [{ currency: 'USD', month: 60 }, { currency: 'EUR', month: 9.5 }]);
	assert.equal(missing, 2);
	assert.equal(money(1240, 'USD'), '$1,240');
	assert.equal(money(9.5, 'EUR'), '\u20ac9.50');
});
