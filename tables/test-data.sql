-- For your laptop only. The café is invented, and tests/stand-ins/payments.json knows its payment.
insert into payments (payment, paid, given_back) values
  ('pay_coffeeandcake001', 1250, 300),
  ('pay_sandwichfortwo01', 1380, 0);
insert into refunds (refund, payment, business, amount, currency, reason, state, message, at, ended) values
  ('ref_coldcoffee000001', 'pay_coffeeandcake001', 'biz_cornercafe000001', 300, 'GBP', 'cold coffee', 'done', null, now() - interval '2 days', now() - interval '2 days'),
  ('ref_wrongsandwich001', 'pay_sandwichfortwo01', 'biz_cornercafe000001', 513, 'GBP', 'wrong sandwich', 'failed',
    'The bank of this card did not take the money. Please ask the customer how else they want it back.', now() - interval '1 day', now() - interval '1 day');
