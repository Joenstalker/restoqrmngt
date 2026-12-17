begin;

alter table public.restaurant_settings
  alter column customer_guide_steps set default '[
    { "title": "Sit", "description": "Check available tables on the floor plan or ask reception to seat you." },
    { "title": "Scan QR & Place Order", "description": "Scan the QR code on your table to browse the menu and send your order." },
    { "title": "Track your order", "description": "Follow live kitchen preparation updates right from your phone." },
    { "title": "Settle Your Bill", "description": "Review your bill anytime and pay at reception when you are ready." }
  ]'::jsonb;

update public.restaurant_settings
   set customer_guide_steps = '[
     { "title": "Sit", "description": "Check available tables on the floor plan or ask reception to seat you." },
     { "title": "Scan QR & Place Order", "description": "Scan the QR code on your table to browse the menu and send your order." },
     { "title": "Track your order", "description": "Follow live kitchen preparation updates right from your phone." },
     { "title": "Settle Your Bill", "description": "Review your bill anytime and pay at reception when you are ready." }
   ]'::jsonb
 where id = 1;

commit;
