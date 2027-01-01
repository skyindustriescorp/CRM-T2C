-- Cria o perfil da equipe T2C. Rode UMA vez, depois de:
-- 1) Supabase > Authentication > Users > Add user > Create new user (seu e-mail e uma senha forte, marcar "Auto Confirm User").
-- 2) Trocar o e-mail abaixo pelo mesmo e rodar aqui no SQL Editor.
insert into usuarios (id, empresa_id, nome, email, cargo)
select id, null, 'Equipe T2C', email, 'admin' from auth.users where email = 'TROQUE-PELO-SEU@EMAIL.com'
on conflict (id) do nothing;
