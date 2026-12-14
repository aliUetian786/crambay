import { ORDER_CODE_PATTERN, paymentConfirmationMessage, updateSettingsSchema, whatsappLink } from '@noteloop/shared';

describe('WhatsApp payment confirmation', () => {
  const msg = paymentConfirmationMessage({
    orderCode: 'NL-7K3P9Q',
    noteTitle: 'OS Notes',
    amount: 1500,
    buyerName: 'Ali',
    buyerEmail: 'ali@example.com',
    transactionId: null,
    paidTo: 'JazzCash 0300-0000000',
  });

  it('carries the order number, note, price and account', () => {
    expect(msg).toContain('Order no: NL-7K3P9Q');
    expect(msg).toContain('Note: OS Notes');
    expect(msg).toContain('Amount: PKR 1,500');
    expect(msg).toContain('Account email: ali@example.com');
    expect(msg).toContain('Paid to: JazzCash 0300-0000000');
  });

  it('builds a wa.me link with digits only and an encoded message', () => {
    const link = whatsappLink('+92 300-1234567', msg);
    expect(link.startsWith('https://wa.me/923001234567?text=')).toBe(true);
    expect(decodeURIComponent(link.split('text=')[1])).toBe(msg);
  });

  it('validates the admin WhatsApp number setting', () => {
    expect(updateSettingsSchema.parse({ whatsappNumber: '+92 300 1234567' }).whatsappNumber).toBe('923001234567');
    expect(updateSettingsSchema.parse({ whatsappNumber: '' }).whatsappNumber).toBe('');
    expect(updateSettingsSchema.safeParse({ whatsappNumber: '12345' }).success).toBe(false);
  });

  it('order numbers are easy to read out (no 0/O/1/I)', () => {
    expect(ORDER_CODE_PATTERN.test('NL-7K3P9Q')).toBe(true);
    expect(ORDER_CODE_PATTERN.test('NL-0O1I23')).toBe(false);
    expect(ORDER_CODE_PATTERN.test('CB-7K3P9Q')).toBe(true); // orders from before the rename
  });
});
