// 사용: DIARY_PASSWORD='비밀번호' node build/encrypt.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { webcrypto as crypto, randomBytes } from 'node:crypto';
const pw = process.env.DIARY_PASSWORD;
if (!pw || pw.length < 10) { console.error('DIARY_PASSWORD(10자 이상)를 환경변수로 넘겨주세요.'); process.exit(1); }
const iters = 600000, salt = randomBytes(16), iv = randomBytes(12);
const km = await crypto.subtle.importKey('raw', new TextEncoder().encode(pw), 'PBKDF2', false, ['deriveKey']);
const key = await crypto.subtle.deriveKey({ name: 'PBKDF2', salt, iterations: iters, hash: 'SHA-256' }, km, { name: 'AES-GCM', length: 256 }, false, ['encrypt']);
const ct = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, readFileSync('data/diary.json'));
const b = x => Buffer.from(x).toString('base64');
writeFileSync('data/diary.enc.json', JSON.stringify({ v: 1, iters, salt: b(salt), iv: b(iv), data: b(ct) }));
console.log('data/diary.enc.json 생성 완료');
