import assert from 'node:assert/strict';
import test from 'node:test';
import { isBlockedPrivateIp, isIpLiteral, stripIpBrackets } from './networkSecurity.ts';
import { isAllowedExtensionHttpsUrl } from '../extensions/runtimeHost.ts';

test('stripIpBrackets removes brackets and normalizes case', () => {
  assert.equal(stripIpBrackets('[::1]'), '::1');
  assert.equal(stripIpBrackets('[::FFFF:7F00:1]'), '::ffff:7f00:1');
  assert.equal(stripIpBrackets(' 127.0.0.1 '), '127.0.0.1');
});

test('isIpLiteral detects IPv4 and bracketed IPv6 literals', () => {
  assert.equal(isIpLiteral('127.0.0.1'), 4);
  assert.equal(isIpLiteral('8.8.8.8'), 4);
  assert.equal(isIpLiteral('[::1]'), 6);
  assert.equal(isIpLiteral('::ffff:7f00:1'), 6);
  assert.equal(isIpLiteral('[::ffff:127.0.0.1]'), 6);
  assert.equal(isIpLiteral('example.com'), 0);
  assert.equal(isIpLiteral('localhost'), 0);
});

test('isBlockedPrivateIp blocks IPv4 private, loopback, metadata, CGNAT, and reserved ranges', () => {
  const blocked = [
    '0.0.0.0',
    '0.1.2.3',
    '10.0.0.1',
    '100.64.0.1',
    '100.127.255.254',
    '127.0.0.1',
    '127.255.255.254',
    '169.254.169.254',
    '172.16.0.1',
    '172.31.255.254',
    '192.0.0.1',
    '192.0.2.1',
    '192.88.99.1',
    '192.168.0.1',
    '198.18.0.1',
    '198.19.255.1',
    '198.51.100.1',
    '203.0.113.1',
    '224.0.0.1',
    '240.0.0.1',
    '255.255.255.255',
  ];
  for (const ip of blocked) {
    assert.equal(isBlockedPrivateIp(ip), true, `Expected ${ip} to be blocked`);
  }
});

test('isBlockedPrivateIp blocks IPv6 loopback, mapped hex/dotted, IPv4-compatible, NAT64, ULA, link-local, multicast, discard', () => {
  const blocked = [
    '::',
    '[::]',
    '::1',
    '[::1]',
    '[::ffff:127.0.0.1]',
    '[::ffff:7f00:1]',
    '::ffff:a9fe:a9fe',
    '::ffff:169.254.169.254',
    '::ffff:0:127.0.0.1',
    '[::7f00:1]',
    '::127.0.0.1',
    '[64:ff9b::127.0.0.1]',
    '64:ff9b::7f00:1',
    '[64:ff9b:1::1]',
    '[100::1]',
    '2001::1',
    '2001:2::1',
    '2001:db8::1',
    '2002:7f00:0001::',
    '2002:a9fe:a9fe::',
    '[fc00::1]',
    '[fd00::1]',
    '[fe80::1]',
    'fe80::1%eth0',
    'fec0::1',
    '[ff02::1]',
  ];
  for (const ip of blocked) {
    assert.equal(isBlockedPrivateIp(ip), true, `Expected ${ip} to be blocked`);
  }
});

test('isBlockedPrivateIp allows public IPv4 and IPv6 addresses', () => {
  const allowed = [
    '1.1.1.1',
    '8.8.8.8',
    '93.184.216.34',
    '100.63.255.255',
    '100.128.0.1',
    '172.15.255.255',
    '172.32.0.1',
    '::ffff:8.8.8.8',
    '::ffff:0808:0808',
    '2606:4700:4700::1111',
    '2001:4860:4860::8888',
  ];
  for (const ip of allowed) {
    assert.equal(isBlockedPrivateIp(ip), false, `Expected ${ip} to be allowed`);
  }
});

test('isAllowedExtensionHttpsUrl blocks bracketed IPv6 loopback and mapped private literals', () => {
  assert.equal(isAllowedExtensionHttpsUrl('https://[::1]/secret').ok, false);
  assert.equal(isAllowedExtensionHttpsUrl('https://[::ffff:127.0.0.1]/secret').ok, false);
  assert.equal(isAllowedExtensionHttpsUrl('https://[::ffff:7f00:1]/secret').ok, false);
  assert.equal(isAllowedExtensionHttpsUrl('https://[64:ff9b::127.0.0.1]/secret').ok, false);
  assert.equal(isAllowedExtensionHttpsUrl('https://169.254.169.254/latest/meta-data/').ok, false);
  assert.equal(isAllowedExtensionHttpsUrl('http://api.example.com/data').ok, false);
  assert.equal(isAllowedExtensionHttpsUrl('https://user:pass@api.example.com/data').ok, false);
  assert.equal(isAllowedExtensionHttpsUrl('https://api.example.com/data').ok, true);
  assert.equal(isAllowedExtensionHttpsUrl('https://[2606:4700:4700::1111]/dns-query').ok, true);
});
