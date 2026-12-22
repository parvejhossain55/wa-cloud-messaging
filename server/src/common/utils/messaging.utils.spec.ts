import * as assert from 'node:assert/strict';
import {
  normalizePhone,
  parseInternationalPhone,
  renderTemplate,
  parseCsvContacts,
  matchesAutoReply,
  randomInt,
  generateApiKey,
} from './messaging.utils';
import { classifyMediaType } from './upload.utils';

// 1. Worldwide E.164 phone parsing across many countries
assert.equal(normalizePhone('+880 1712-345678'), '8801712345678');
assert.equal(normalizePhone('01712345678', '880'), '8801712345678');
assert.equal(normalizePhone('01712345678', 'BD'), '8801712345678');
// US (no leading 0 in local numbers!)
assert.equal(normalizePhone('(415) 555-2671', 'US'), '14155552671');
assert.equal(normalizePhone('(415) 555-2671', '1'), '14155552671');
assert.equal(normalizePhone('+1 415-555-2671'), '14155552671');
// UK (trunk 0 & 00 exit prefix)
assert.equal(normalizePhone('07400 123456', 'GB'), '447400123456');
assert.equal(normalizePhone('00447400123456'), '447400123456');
// India (no trunk 0 on mobile numbers)
assert.equal(normalizePhone('98765 43210', 'IN'), '919876543210');
assert.equal(normalizePhone('98765 43210', '91'), '919876543210');
// UAE & Saudi Arabia
assert.equal(normalizePhone('050 123 4567', 'AE'), '971501234567');
assert.equal(normalizePhone('050 123 4567', 'SA'), '966501234567');
// Germany, Brazil, Argentina, Australia, Japan
assert.equal(normalizePhone('+49 151 23456789'), '4915123456789');
assert.equal(normalizePhone('+55 11 91234-5678'), '5511912345678');
assert.equal(normalizePhone('+54 9 11 2345-6789'), '5491123456789');
assert.equal(normalizePhone('0412 345 678', 'AU'), '61412345678');
assert.equal(normalizePhone('090-1234-5678', 'JP'), '819012345678');
// Country metadata check
const gb = parseInternationalPhone('+44 7400 123456');
assert.equal(gb?.country, 'GB');
assert.equal(gb?.callingCode, '44');
assert.equal(gb?.e164, '+447400123456');
// Invalid inputs
assert.equal(normalizePhone('123'), null);
assert.equal(normalizePhone(''), null);

// 2. Template rendering
assert.equal(
  renderTemplate('Hello {{ name }}, your order {{Order_Id}} is ready!', {
    name: 'Rahim',
    order_id: '#1042',
  }),
  'Hello Rahim, your order #1042 is ready!',
);
assert.equal(renderTemplate('Hi {{missing}}!', {}), 'Hi !');

// 3. Mixed-country CSV parsing (international + per-row country + fallback default country)
const mixedCsv = [
  'phone,name,city',
  '01712345678,"Karim, Jr.",Dhaka',
  '8801712345678,Duplicate,Dhaka',
  '+1 (415) 555-2671,Alice,San Francisco',
  '00447400123456,Bob,London',
  '+971501234567,Omar,Dubai',
  'bad-number,Nobody,Nowhere',
].join('\n');
const parsed = parseCsvContacts(mixedCsv, 'BD');
assert.equal(parsed.contacts.length, 4);
assert.equal(parsed.invalid.length, 1);
assert.equal(parsed.contacts[0].phone, '8801712345678');
assert.equal(parsed.contacts[0].country, 'BD');
assert.equal(parsed.contacts[1].phone, '14155552671');
assert.equal(parsed.contacts[1].country, 'US');
assert.equal(parsed.contacts[2].phone, '447400123456');
assert.equal(parsed.contacts[2].country, 'GB');
assert.equal(parsed.contacts[3].phone, '971501234567');
assert.equal(parsed.contacts[3].country, 'AE');

// 4. Auto-reply matching
assert.equal(matchesAutoReply('  PRICE ', 'price', 'exact'), true);
assert.equal(matchesAutoReply('what is the price?', 'price', 'exact'), false);
assert.equal(matchesAutoReply('what is the price?', 'price', 'contains'), true);
assert.equal(matchesAutoReply('Order #55', 'order', 'starts_with'), true);
assert.equal(matchesAutoReply('my order #55', 'order', 'starts_with'), false);

// 5. Random delay bounds & API key format
for (let i = 0; i < 20; i++) {
  const n = randomInt(5, 15);
  assert.ok(n >= 5 && n <= 15);
}
assert.match(generateApiKey(), /^wac_[a-f0-9]{48}$/);

// 6. Media classification
assert.equal(classifyMediaType('image/png'), 'image');
assert.equal(classifyMediaType('application/pdf'), 'document');
assert.equal(classifyMediaType('application/x-executable'), 'none');

console.log('All worldwide NestJS messaging & upload utility tests passed!');
