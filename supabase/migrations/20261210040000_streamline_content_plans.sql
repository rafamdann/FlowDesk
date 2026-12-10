-- ============================================================================
-- Streamline: the content plan builder.
--
-- A batch's content plan used to be a link to a document made elsewhere. It
-- is now built here: 8 reference videos, each with a link, a frame from the
-- video, a description and an analysis. The AI reviews each one against the
-- rules below; a refused video waits for a person to approve it anyway. Once
-- approved, the AI rewrites the text to the house length and style, and when
-- all 8 are in, the app draws the client's PDF and saves it to the batch.
--
-- What this adds:
--   * per client: the design the PDF uses (theme), the client's rules and the
--     facts the AI may use, and the usual time, place and videographer;
--   * streamline_plans: one per batch, with the summary, the typed note line,
--     the needs table and the finished PDF;
--   * streamline_plan_videos: the videos of a plan, raw and rewritten;
--   * the private storage bucket "streamline" for frames and PDFs;
--   * December 2026's four plans as history, so the AI can see which formats
--     each client has already had.
--
-- Admins only (the owner), like the rest of the streamline process. Nothing
-- existing is changed except new columns on streamline_clients.
-- ============================================================================

alter table public.streamline_clients
  add column if not exists theme text,
  add column if not exists rules text not null default '',
  add column if not exists facts text not null default '',
  add column if not exists default_time text,
  add column if not exists default_location text,
  add column if not exists default_videographer text;

create table if not exists public.streamline_plans (
  id uuid primary key default gen_random_uuid(),
  batch_id uuid not null unique references public.streamline_batches(id) on delete cascade,
  recording_time text,
  location text,
  videographer text,
  -- The short line under the summary, typed by hand.
  note text not null default '',
  -- Written by the AI once the videos are in; editable.
  summary text not null default '',
  -- {"pessoas": [{"text": "...", "videos": [1, 2]}], "produtos": [...], "espaco": [...]}
  needs jsonb,
  pdf_path text,
  pdf_built_at timestamptz,
  -- Plans made before the builder existed, loaded from their PDFs.
  imported boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.streamline_plan_videos (
  id uuid primary key default gen_random_uuid(),
  plan_id uuid not null references public.streamline_plans(id) on delete cascade,
  position int not null check (position between 1 and 12),
  -- What the person enters.
  link text not null default '',
  screenshot_path text,
  description text not null default '',
  analysis text not null default '',
  purpose text,
  subject text,
  -- draft: not reviewed since the last change; refused: waiting for a person;
  -- approved: by the AI, or by a person over the AI's refusal.
  status text not null default 'draft' check (status in ('draft', 'refused', 'approved')),
  -- {"refusals": [{"rule": "...", "reason": "..."}], "warnings": [{"kind": "...", "message": "..."}]}
  verdict jsonb,
  approved_by uuid references public.users(id) on delete set null,
  approved_at timestamptz,
  -- What goes in the PDF.
  account text not null default '',
  metric text not null default '',
  title text not null default '',
  idea text not null default '',
  why text not null default '',
  needs text not null default '',
  rewritten_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (plan_id, position)
);
create index if not exists streamline_plan_videos_plan_idx on public.streamline_plan_videos(plan_id);

alter table public.streamline_plans enable row level security;
alter table public.streamline_plan_videos enable row level security;

do $$
declare
  t text;
begin
  foreach t in array array['streamline_plans', 'streamline_plan_videos'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('drop policy if exists %I on public.%I', t || '_owner', t);
    execute format(
      'create policy %I on public.%I for all to authenticated using (public.is_owner()) with check (public.is_owner())',
      t || '_owner', t
    );
  end loop;
end $$;

-- Frames from the reference videos and the finished PDFs:
--   frames/{planId}/{position}-{time}.jpg
--   plans/{batchId}/{file}.pdf
insert into storage.buckets (id, name, public)
values ('streamline', 'streamline', false)
on conflict (id) do nothing;

drop policy if exists "streamline_select" on storage.objects;
drop policy if exists "streamline_insert" on storage.objects;
drop policy if exists "streamline_update" on storage.objects;
drop policy if exists "streamline_delete" on storage.objects;
create policy "streamline_select" on storage.objects for select to authenticated
  using (bucket_id = 'streamline' and public.is_owner());
create policy "streamline_insert" on storage.objects for insert to authenticated
  with check (bucket_id = 'streamline' and public.is_owner());
create policy "streamline_update" on storage.objects for update to authenticated
  using (bucket_id = 'streamline' and public.is_owner())
  with check (bucket_id = 'streamline' and public.is_owner());
create policy "streamline_delete" on storage.objects for delete to authenticated
  using (bucket_id = 'streamline' and public.is_owner());

-- ---------------------------------------------------------------------------
-- The four clients: their PDF design, usual recording details, rules and
-- facts. Only filled where still empty, so running this again changes nothing
-- someone has edited since.
-- ---------------------------------------------------------------------------

update public.streamline_clients c set
  theme = coalesce(c.theme, v.theme),
  default_time = coalesce(c.default_time, v.time),
  default_location = coalesce(c.default_location, v.location),
  default_videographer = coalesce(c.default_videographer, v.videographer),
  rules = case when c.rules = '' then v.rules else c.rules end,
  facts = case when c.facts = '' then v.facts else c.facts end
from (values
  ('Okulya Café', 'okulya', '07:30', 'Okulya Café, Talatona', null,
   $r$Não mostrar clientes na câmara.
Nada que faça o Okulya parecer caro.
Não filmar a cozinha.$r$,
   $f$O Okulya Café fica na Rua do Mat, em Talatona.
Aberto todos os dias a partir das 7h.
O prato do dia, servido do buffet, custa 5.000 Kz.
Grande parte de quem vem trabalha nos escritórios de Talatona.
Há café, sanduíches, e bolos e pastelaria na vitrine.$f$),
  ('Restaurante Bessangana', 'bessangana', '08:30', 'Bessangana, Ilha de Luanda', 'Celestino Ndofula',
   '',
   $f$O Bessangana fica na Ilha de Luanda.
Tem sala, bar e esplanada.
A cozinha tem grelha e serve marisco.
Aceita reservas por telefone.$f$),
  ('Sra. Tasca', 'sra-tasca', '08:30', 'Sra. Tasca, Maianga', 'Celestino Ndofula',
   '',
   $f$A Sra. Tasca é um restaurante português na Maianga, em Luanda.
A música portuguesa faz parte da identidade da casa.
Os pratos são feitos à mão, na cozinha da casa.$f$),
  ('Espaço Luanda', 'espaco-luanda', '08:30', 'Espaço Luanda, Talatona', 'Celestino Ndofula',
   '',
   $f$O Espaço Luanda é um restaurante e lounge em Talatona.
Tem cozinha e um bar de cocktails.
Em dezembro, a sala é decorada para o Natal.$f$)
) as v(name, theme, time, location, videographer, rules, facts)
where c.name = v.name;

-- ---------------------------------------------------------------------------
-- History: December 2026's four plans, from their PDFs, on each client's
-- first December batch. Skipped for a client whose batch already has a plan.
-- They have no frames, so they are kept as records, not rebuilt as PDFs.
-- ---------------------------------------------------------------------------

do $$
declare
  cid uuid;
  bid uuid;
  pid uuid;
begin
  select id into cid from public.streamline_clients where name = $q$Okulya Café$q$ order by created_at limit 1;
  if cid is null then return; end if;
  insert into public.streamline_batches (client_id, month, half, recording_date)
  values (cid, '2026-12-01', 1, '2026-12-07')
  on conflict (client_id, month, half)
    do update set recording_date = coalesce(public.streamline_batches.recording_date, excluded.recording_date)
  returning id into bid;
  if exists (select 1 from public.streamline_plans where batch_id = bid) then return; end if;
  insert into public.streamline_plans (batch_id, recording_time, location, videographer, note, summary, imported)
  values (bid, '07:30', $q$Okulya Café, Talatona$q$, null, $q$Os vídeos editados são enviados até 14 de dezembro, para aprovação em 48 horas.$q$, $q$Oito vídeos curtos, gravados num só dia e publicados duas vezes por semana. Três fazem rir, dois mostram o café e o sanduíche como nunca os viram, dois apresentam a casa e quem a faz, e um põe toda a gente a escolher o seu doce. Juntos, mostram o Okulya como o sítio de todos os momentos do dia, com comida que dá vontade e preço que cabe no bolso.$q$, true)
  returning id into pid;
  insert into public.streamline_plan_videos
    (plan_id, position, link, purpose, subject, account, metric, title, idea, why, needs, description, analysis, status)
  values
    (pid, 1, $q$https://www.instagram.com/reels/DgHU_0lSqzS/$q$, $q$Artístico$q$, $q$Comida$q$, $q$Gulabo & Co$q$, $q$820 gostos$q$, $q$Sanduíche em stop motion$q$, $q$O sanduíche monta-se e desmonta-se sozinho em stop motion, camada a camada, num ritmo rápido e com música leve. No fim, um plano fechado e cinematográfico mostra-o pronto, de perto.$q$, $q$Os cortes rápidos do início prendem a atenção logo nos primeiros segundos. O plano final faz o resto: mostra o produto tão de perto que dá fome, e vende sem precisar de uma palavra.$q$, $q$1 sanduíche e 1 pessoa para ajudar a preparar e segurar.$q$, $q$O sanduíche monta-se e desmonta-se sozinho em stop motion, camada a camada, num ritmo rápido e com música leve. No fim, um plano fechado e cinematográfico mostra-o pronto, de perto. Precisamos de 1 sanduíche e 1 pessoa para ajudar a preparar e segurar.$q$, $q$Os cortes rápidos do início prendem a atenção logo nos primeiros segundos. O plano final faz o resto: mostra o produto tão de perto que dá fome, e vende sem precisar de uma palavra.$q$, 'approved'),
    (pid, 2, $q$https://www.instagram.com/reels/DgAOZpgBfUb/$q$, $q$Humor$q$, $q$Combinação$q$, $q$Oh Brüder Cafeteria$q$, $q$480 gostos$q$, $q$Para cada momento, o Okulya$q$, $q$O texto no ecrã muda de momento: "Foste promovido", "Conseguiste o emprego", "Acabou o namoro", "Primeiro encontro". A cada um, o garçom pousa na mesa o café, o bolo ou o sanduíche certo para a ocasião. Em dezembro, fecha com "Último dia antes das férias de Natal".$q$, $q$Toda a gente se revê numa das situações, ri-se e envia o vídeo a quem está a viver o mesmo. O lado do trabalho fala com os escritórios de Talatona, que são grande parte de quem vem ao Okulya, e a mensagem fica: aconteça o que acontecer, o Okulya está lá.$q$, $q$1 garçom, e café, bolos e pastelaria da vitrine, que voltam para a vitrine depois. O café e o sanduíche dos vídeos 1 e 4 entram também aqui.$q$, $q$O texto no ecrã muda de momento: "Foste promovido", "Conseguiste o emprego", "Acabou o namoro", "Primeiro encontro". A cada um, o garçom pousa na mesa o café, o bolo ou o sanduíche certo para a ocasião. Em dezembro, fecha com "Último dia antes das férias de Natal". Precisamos de 1 garçom, e café, bolos e pastelaria da vitrine, que voltam para a vitrine depois. O café e o sanduíche dos vídeos 1 e 4 entram também aqui.$q$, $q$Toda a gente se revê numa das situações, ri-se e envia o vídeo a quem está a viver o mesmo. O lado do trabalho fala com os escritórios de Talatona, que são grande parte de quem vem ao Okulya, e a mensagem fica: aconteça o que acontecer, o Okulya está lá.$q$, 'approved'),
    (pid, 3, $q$https://www.instagram.com/p/DLMbM_yzNK1/$q$, $q$Pessoas$q$, $q$Espaço$q$, $q$Osteria Renata$q$, $q$31 mil gostos$q$, $q$A equipa do Okulya$q$, $q$Clips curtos e luminosos da equipa a sorrir para a câmara, misturados com o café a ser tirado, o sanduíche a ser preparado, a fachada e a sala com clientes ao fundo. Como na referência, passam três clips ao mesmo tempo, um por cima do outro.$q$, $q$Mostra as pessoas por trás do balcão e dá ao espaço um tom acolhedor e familiar. Quem vê sente que já conhece a casa antes de entrar, e isso torna a primeira visita mais fácil.$q$, $q$2 a 3 funcionários que aceitem aparecer: só têm de sorrir para a câmara. O resto é filmado durante os outros vídeos.$q$, $q$Clips curtos e luminosos da equipa a sorrir para a câmara, misturados com o café a ser tirado, o sanduíche a ser preparado, a fachada e a sala com clientes ao fundo. Como na referência, passam três clips ao mesmo tempo, um por cima do outro. Precisamos de 2 a 3 funcionários que aceitem aparecer: só têm de sorrir para a câmara. O resto é filmado durante os outros vídeos.$q$, $q$Mostra as pessoas por trás do balcão e dá ao espaço um tom acolhedor e familiar. Quem vê sente que já conhece a casa antes de entrar, e isso torna a primeira visita mais fácil.$q$, 'approved'),
    (pid, 4, $q$https://www.instagram.com/reels/DeSOVQngjHh/$q$, $q$Artístico$q$, $q$Bebidas$q$, $q$Callycoffee$q$, $q$2.512 gostos$q$, $q$Do grão à chávena$q$, $q$Stop motion filmado de cima: os grãos, o café moído, o café tirado e a chávena pronta, em poucos segundos.$q$, $q$Simples, como um bom café. Por ser tão curto, vê-se mais do que uma vez, e cada repetição ajuda o vídeo a chegar a mais pessoas. Lembra a quem passa por Talatona que o café do Okulya está à espera.$q$, $q$1 café, alguns grãos e café moído, e 1 pessoa para ajudar a preparar e segurar. O café volta a ser usado no vídeo 2.$q$, $q$Stop motion filmado de cima: os grãos, o café moído, o café tirado e a chávena pronta, em poucos segundos. Precisamos de 1 café, alguns grãos e café moído, e 1 pessoa para ajudar a preparar e segurar. O café volta a ser usado no vídeo 2.$q$, $q$Simples, como um bom café. Por ser tão curto, vê-se mais do que uma vez, e cada repetição ajuda o vídeo a chegar a mais pessoas. Lembra a quem passa por Talatona que o café do Okulya está à espera.$q$, 'approved'),
    (pid, 5, $q$https://www.instagram.com/p/DDNzPvgzgBu/$q$, $q$Humor$q$, $q$Espaço$q$, $q$Kaprica$q$, $q$59 mil gostos$q$, $q$Onde?$q$, $q$Uma conversa só em voz, com legendas, por cima de imagens cinematográficas do Okulya. "Onde estás?" "No Okulya Café." "Onde?" "Em Talatona." "Onde?" "Na Rua do Mat." E continua, cada resposta mais precisa, enquanto passam a fachada, a cozinha, os pratos e a sala. Fecha com o nome, a morada e o horário: aberto todos os dias a partir das 7h.$q$, $q$A pergunta repetida cria um ritmo que faz sorrir e prende até ao fim, porque toda a gente quer saber onde vai parar. Pelo caminho, ensina onde fica o Okulya sem parecer um anúncio, e as imagens fazem o resto: quem vê fica com vontade de lá ir.$q$, $q$imagens da fachada e da rua, gravadas no mesmo dia. As restantes imagens vêm das outras gravações, e as vozes são gravadas pela nossa equipa.$q$, $q$Uma conversa só em voz, com legendas, por cima de imagens cinematográficas do Okulya. "Onde estás?" "No Okulya Café." "Onde?" "Em Talatona." "Onde?" "Na Rua do Mat." E continua, cada resposta mais precisa, enquanto passam a fachada, a cozinha, os pratos e a sala. Fecha com o nome, a morada e o horário: aberto todos os dias a partir das 7h. Precisamos de imagens da fachada e da rua, gravadas no mesmo dia. As restantes imagens vêm das outras gravações, e as vozes são gravadas pela nossa equipa.$q$, $q$A pergunta repetida cria um ritmo que faz sorrir e prende até ao fim, porque toda a gente quer saber onde vai parar. Pelo caminho, ensina onde fica o Okulya sem parecer um anúncio, e as imagens fazem o resto: quem vê fica com vontade de lá ir.$q$, 'approved'),
    (pid, 6, $q$https://www.instagram.com/p/Dc4vrMrRery/$q$, $q$Humor$q$, $q$Comida$q$, $q$Star India$q$, $q$90 mil gostos$q$, $q$O dinheiro não compra a felicidade$q$, $q$O prato do dia servido do buffet, em planos fechados, com o texto: "Nem todo o dinheiro do mundo compra a felicidade. Mas 5.000 Kz compram o prato do dia."$q$, $q$Pega numa frase que toda a gente conhece e muda-lhe o final, o que faz sorrir e fica na memória. E mostra, sem rodeios, que almoçar bem no Okulya cabe no orçamento de quem trabalha em Talatona.$q$, $q$1 prato do dia servido do buffet e 1 pessoa para ajudar. Gravado à hora do almoço, quando o prato do dia está pronto.$q$, $q$O prato do dia servido do buffet, em planos fechados, com o texto: "Nem todo o dinheiro do mundo compra a felicidade. Mas 5.000 Kz compram o prato do dia." Precisamos de 1 prato do dia servido do buffet e 1 pessoa para ajudar. Gravado à hora do almoço, quando o prato do dia está pronto.$q$, $q$Pega numa frase que toda a gente conhece e muda-lhe o final, o que faz sorrir e fica na memória. E mostra, sem rodeios, que almoçar bem no Okulya cabe no orçamento de quem trabalha em Talatona.$q$, 'approved'),
    (pid, 7, $q$https://www.instagram.com/reel/Ddn_TMRTm-x/$q$, $q$Pessoas$q$, $q$Combinação$q$, $q$Murray River Salt com a Osteria Renata$q$, $q$608 gostos$q$, $q$Quem é o Okulya$q$, $q$O gerente fala sobre quem é o Okulya e o que o torna diferente. A pergunta nunca aparece: só se ouve a resposta. A voz dele, legendada, passa por cima de imagens do espaço, da comida a ser preparada e da equipa, sempre ligadas ao que está a dizer, e de vez em quando volta a aparecer a falar para a câmara.$q$, $q$Uma pessoa real a falar da sua casa cria uma confiança que nenhum anúncio consegue. Sem a pergunta no ecrã, parece uma conversa e não uma entrevista, e as imagens por cima tornam cada frase concreta. É o vídeo que apresenta o Okulya a quem ainda não o conhece.$q$, $q$o gerente, cerca de 10 minutos. As imagens por cima vêm das gravações dos outros vídeos.$q$, $q$O gerente fala sobre quem é o Okulya e o que o torna diferente. A pergunta nunca aparece: só se ouve a resposta. A voz dele, legendada, passa por cima de imagens do espaço, da comida a ser preparada e da equipa, sempre ligadas ao que está a dizer, e de vez em quando volta a aparecer a falar para a câmara. Precisamos de o gerente, cerca de 10 minutos. As imagens por cima vêm das gravações dos outros vídeos.$q$, $q$Uma pessoa real a falar da sua casa cria uma confiança que nenhum anúncio consegue. Sem a pergunta no ecrã, parece uma conversa e não uma entrevista, e as imagens por cima tornam cada frase concreta. É o vídeo que apresenta o Okulya a quem ainda não o conhece.$q$, 'approved'),
    (pid, 8, $q$https://www.instagram.com/p/DepELHXof3A/$q$, $q$Interação$q$, $q$Comida$q$, $q$UK's Most Viral Desserts$q$, $q$12 mil gostos$q$, $q$Só podes escolher um$q$, $q$Os bolos e a pastelaria da vitrine, numerados num tabuleiro e filmados de cima, só com as mãos. Texto no ecrã: "Só podes escolher um. Qual escolhes?"$q$, $q$Toda a gente tem uma resposta, por isso comenta, e cada comentário leva o vídeo a mais pessoas. Na referência, há um comentário por cada quatro gostos. E quem escolhe já se está a imaginar no Okulya a pedir aquele doce.$q$, $q$os bolos e a pastelaria da vitrine, já usados no vídeo 2, e 1 pessoa para segurar o tabuleiro, só com as mãos.$q$, $q$Os bolos e a pastelaria da vitrine, numerados num tabuleiro e filmados de cima, só com as mãos. Texto no ecrã: "Só podes escolher um. Qual escolhes?" Precisamos de os bolos e a pastelaria da vitrine, já usados no vídeo 2, e 1 pessoa para segurar o tabuleiro, só com as mãos.$q$, $q$Toda a gente tem uma resposta, por isso comenta, e cada comentário leva o vídeo a mais pessoas. Na referência, há um comentário por cada quatro gostos. E quem escolhe já se está a imaginar no Okulya a pedir aquele doce.$q$, 'approved');
  update public.streamline_plan_videos set approved_at = now(), rewritten_at = now() where plan_id = pid;
end $$;

do $$
declare
  cid uuid;
  bid uuid;
  pid uuid;
begin
  select id into cid from public.streamline_clients where name = $q$Sra. Tasca$q$ order by created_at limit 1;
  if cid is null then return; end if;
  insert into public.streamline_batches (client_id, month, half, recording_date)
  values (cid, '2026-12-01', 1, '2026-12-08')
  on conflict (client_id, month, half)
    do update set recording_date = coalesce(public.streamline_batches.recording_date, excluded.recording_date)
  returning id into bid;
  if exists (select 1 from public.streamline_plans where batch_id = bid) then return; end if;
  insert into public.streamline_plans (batch_id, recording_time, location, videographer, note, summary, imported)
  values (bid, '08:30', $q$Sra. Tasca, Maianga$q$, $q$Celestino Ndofula$q$, $q$A cozinha grava-se de manhã, enquanto se preparam os pratos do dia.$q$, $q$Oito vídeos curtos, gravados num só dia. Quatro mostram o trabalho da cozinha de perto, três mostram o espaço e os detalhes da casa ao som de música portuguesa e um conta a história de um ingrediente. Juntos, mostram a Sra. Tasca como uma casa portuguesa com alma, onde tudo é feito à mão.$q$, true)
  returning id into pid;
  insert into public.streamline_plan_videos
    (plan_id, position, link, purpose, subject, account, metric, title, idea, why, needs, description, analysis, status)
  values
    (pid, 1, $q$https://www.instagram.com/p/DSzC7daEiop/$q$, $q$Artístico$q$, $q$Comida$q$, $q$Osteria Renata$q$, $q$160 mil gostos$q$, $q$A arte do feito à mão$q$, $q$Planos fechados e calmos dos últimos detalhes feitos à mão: as mãos a pôr a guarnição final, a empratar com cuidado, o garçom a pousar o prato e a bebida na mesa. Tudo ao som de música portuguesa, com o texto "A arte do feito à mão".$q$, $q$O ritmo lento e a música portuguesa dão à casa uma identidade forte e acolhedora. Mostrar as mãos nos últimos detalhes diz, em poucas palavras, que aqui tudo é feito com cuidado.$q$, $q$1 garçom para aparecer no vídeo a servir, os toques finais do prato com molho, e 1 bebida decorada, que pode ser só para o vídeo. Filmamos ao longo do dia, e a música escolhemos nós na edição.$q$, $q$Planos fechados e calmos dos últimos detalhes feitos à mão: as mãos a pôr a guarnição final, a empratar com cuidado, o garçom a pousar o prato e a bebida na mesa. Tudo ao som de música portuguesa, com o texto "A arte do feito à mão". Precisamos de 1 garçom para aparecer no vídeo a servir, os toques finais do prato com molho, e 1 bebida decorada, que pode ser só para o vídeo. Filmamos ao longo do dia, e a música escolhemos nós na edição.$q$, $q$O ritmo lento e a música portuguesa dão à casa uma identidade forte e acolhedora. Mostrar as mãos nos últimos detalhes diz, em poucas palavras, que aqui tudo é feito com cuidado.$q$, 'approved'),
    (pid, 2, $q$https://www.instagram.com/p/Ddt-EdioI0-/$q$, $q$Artístico$q$, $q$Comida$q$, $q$Coach Grill$q$, $q$1.165 gostos$q$, $q$Talheres ao contrário$q$, $q$O guardanapo, o garfo e a faca caem para cima em vez de cair para baixo, ao som da música. Depois, esses talheres são usados para comer: a faca e o garfo a cortar o prato, já servido na mesa.$q$, $q$Os talheres a cair para cima confundem e prendem a atenção logo no início. Com a música, dão ao vídeo um ar elegante, e a seguir a comida mostra para que servem.$q$, $q$1 garfo, 1 faca e 1 guardanapo, e os 2 pratos do dia, filmados numa mesa antes de serem servidos. De preferência, com os talheres a cortar o prato.$q$, $q$O guardanapo, o garfo e a faca caem para cima em vez de cair para baixo, ao som da música. Depois, esses talheres são usados para comer: a faca e o garfo a cortar o prato, já servido na mesa. Precisamos de 1 garfo, 1 faca e 1 guardanapo, e os 2 pratos do dia, filmados numa mesa antes de serem servidos. De preferência, com os talheres a cortar o prato.$q$, $q$Os talheres a cair para cima confundem e prendem a atenção logo no início. Com a música, dão ao vídeo um ar elegante, e a seguir a comida mostra para que servem.$q$, 'approved'),
    (pid, 3, $q$https://www.instagram.com/reels/DfXFu8JCbYo/$q$, $q$Culinário$q$, $q$Comida$q$, $q$mediterraneanhourrecipes$q$, $q$42 mil gostos$q$, $q$Ainda a crepitar$q$, $q$Um só plano, sem cortes e sem música: um prato acabado de sair do lume, ainda a crepitar, filmado muito de perto. Ouve-se apenas o som do prato quente.$q$, $q$Sem edição, parece real, e é. O som e o vapor dão água na boca, e por ser curto vê-se em repetição. É o vídeo que se envia a um amigo com um "vamos?".$q$, $q$o prato com molho, acabado de sair do lume, a crepitar na frigideira durante alguns segundos.$q$, $q$Um só plano, sem cortes e sem música: um prato acabado de sair do lume, ainda a crepitar, filmado muito de perto. Ouve-se apenas o som do prato quente. Precisamos de o prato com molho, acabado de sair do lume, a crepitar na frigideira durante alguns segundos.$q$, $q$Sem edição, parece real, e é. O som e o vapor dão água na boca, e por ser curto vê-se em repetição. É o vídeo que se envia a um amigo com um "vamos?".$q$, 'approved'),
    (pid, 4, $q$https://www.instagram.com/p/DIX1wQagDvC/$q$, $q$Artístico$q$, $q$Espaço$q$, $q$Osteria Renata$q$, $q$8.177 gostos$q$, $q$Um dia na Sra. Tasca$q$, $q$Planos bonitos e luminosos do espaço e da cozinha, ao som de música portuguesa: a massa a ser preparada, o queijo ralado sobre o prato, a sala com as mesas postas, um garçom a segurar uma garrafa de vinho e, no fim, o garçom à porta do restaurante.$q$, $q$Mostra a casa como um lugar com alma e com cuidado em cada detalhe. Quem vê fica com vontade de lá estar, e a música dá ao vídeo a identidade da Sra. Tasca.$q$, $q$1 garçom para aparecer à porta do restaurante e a segurar 1 garrafa de vinho (só para o vídeo, não é aberta), a sala arrumada com as mesas postas, e a cozinha durante a preparação. A música escolhemos nós.$q$, $q$Planos bonitos e luminosos do espaço e da cozinha, ao som de música portuguesa: a massa a ser preparada, o queijo ralado sobre o prato, a sala com as mesas postas, um garçom a segurar uma garrafa de vinho e, no fim, o garçom à porta do restaurante. Precisamos de 1 garçom para aparecer à porta do restaurante e a segurar 1 garrafa de vinho (só para o vídeo, não é aberta), a sala arrumada com as mesas postas, e a cozinha durante a preparação. A música escolhemos nós.$q$, $q$Mostra a casa como um lugar com alma e com cuidado em cada detalhe. Quem vê fica com vontade de lá estar, e a música dá ao vídeo a identidade da Sra. Tasca.$q$, 'approved'),
    (pid, 5, $q$https://www.instagram.com/p/DK6jGSmzjOM/$q$, $q$Curiosidade$q$, $q$Comida$q$, $q$Osteria Renata$q$, $q$170 mil gostos$q$, $q$Isto é…$q$, $q$Uma voz explica o que torna especial um ingrediente à vossa escolha, com as palavras a aparecer no ecrã. Na referência, é a radiatori, a massa que agarra o molho como uma esponja.$q$, $q$Quem vê aprende alguma coisa nos primeiros segundos e fica para saber o resto. Contar a história de um só ingrediente faz comentar e dá à casa uma história só sua.$q$, $q$saber qual é o ingrediente ou prato que vos distingue no menu. Depois adaptamos a ideia e escrevemos o texto com o chef, em 5 minutos.$q$, $q$Uma voz explica o que torna especial um ingrediente à vossa escolha, com as palavras a aparecer no ecrã. Na referência, é a radiatori, a massa que agarra o molho como uma esponja. Precisamos de saber qual é o ingrediente ou prato que vos distingue no menu. Depois adaptamos a ideia e escrevemos o texto com o chef, em 5 minutos.$q$, $q$Quem vê aprende alguma coisa nos primeiros segundos e fica para saber o resto. Contar a história de um só ingrediente faz comentar e dá à casa uma história só sua.$q$, 'approved'),
    (pid, 6, $q$https://www.instagram.com/p/DJyTVzVSWuz/$q$, $q$Culinário$q$, $q$Comida$q$, $q$uncltrdmedia$q$, $q$21,1 mil gostos$q$, $q$Cozinha com garra$q$, $q$Planos rápidos e fortes da preparação: o tempero atirado para a frigideira, o molho a ferver, o vapor, as mãos a trabalhar com energia. No fim, o prato pronto na mesa.$q$, $q$A energia da cozinha passa para quem vê. O ritmo forte e os planos de perto tornam a preparação de um prato num pequeno espetáculo.$q$, $q$o prato com molho a ser preparado na frigideira, que fique bonito enquanto cozinha, e o chef a cozinhar, seguindo algumas indicações do videógrafo.$q$, $q$Planos rápidos e fortes da preparação: o tempero atirado para a frigideira, o molho a ferver, o vapor, as mãos a trabalhar com energia. No fim, o prato pronto na mesa. Precisamos de o prato com molho a ser preparado na frigideira, que fique bonito enquanto cozinha, e o chef a cozinhar, seguindo algumas indicações do videógrafo.$q$, $q$A energia da cozinha passa para quem vê. O ritmo forte e os planos de perto tornam a preparação de um prato num pequeno espetáculo.$q$, 'approved'),
    (pid, 7, $q$https://www.instagram.com/reels/DfCFE5GzQue/$q$, $q$Culinário$q$, $q$Comida$q$, $q$flavourfood.in$q$, $q$1.500 republicações$q$, $q$Do cru ao prato$q$, $q$Um prato limpo, com um ingrediente principal, preparado passo a passo, do cru ao prato. Filmado de um só ângulo, muito perto da comida, sem transições e sem música: só o som real da preparação, quase ASMR.$q$, $q$Sem música, sem efeitos e sempre do mesmo ângulo, nada distrai da comida. O som e os planos muito fechados prendem quem vê do primeiro corte ao prato pronto, e mostram o cuidado em cada passo.$q$, $q$o segundo prato do dia: simples e limpo, com vários passos de preparação e um ingrediente principal que fique bem de perto. Uma tábua escura e luvas pretas ajudam, se houver.$q$, $q$Um prato limpo, com um ingrediente principal, preparado passo a passo, do cru ao prato. Filmado de um só ângulo, muito perto da comida, sem transições e sem música: só o som real da preparação, quase ASMR. Precisamos de o segundo prato do dia: simples e limpo, com vários passos de preparação e um ingrediente principal que fique bem de perto. Uma tábua escura e luvas pretas ajudam, se houver.$q$, $q$Sem música, sem efeitos e sempre do mesmo ângulo, nada distrai da comida. O som e os planos muito fechados prendem quem vê do primeiro corte ao prato pronto, e mostram o cuidado em cada passo.$q$, 'approved'),
    (pid, 8, $q$https://www.instagram.com/p/DW0GXNFj_fS/$q$, $q$Culinário$q$, $q$Espaço$q$, $q$Picnicka$q$, $q$59,6 mil gostos$q$, $q$Antes de chegar à mesa$q$, $q$O chef ou um garçom pousa os pratos no balcão, um a um. Cada prato fica parado por um instante, a câmara aproxima-se e aparece o nome e os ingredientes no ecrã, antes de seguir para a mesa.$q$, $q$Parar a imagem obriga quem vê a olhar para o detalhe de cada prato. É uma forma bonita e clara de apresentar o menu, prato a prato.$q$, $q$o chef ou 1 garçom, e os 2 pratos do dia, pousados no balcão um a um, e os nomes e ingredientes de cada um.$q$, $q$O chef ou um garçom pousa os pratos no balcão, um a um. Cada prato fica parado por um instante, a câmara aproxima-se e aparece o nome e os ingredientes no ecrã, antes de seguir para a mesa. Precisamos de o chef ou 1 garçom, e os 2 pratos do dia, pousados no balcão um a um, e os nomes e ingredientes de cada um.$q$, $q$Parar a imagem obriga quem vê a olhar para o detalhe de cada prato. É uma forma bonita e clara de apresentar o menu, prato a prato.$q$, 'approved');
  update public.streamline_plan_videos set approved_at = now(), rewritten_at = now() where plan_id = pid;
end $$;

do $$
declare
  cid uuid;
  bid uuid;
  pid uuid;
begin
  select id into cid from public.streamline_clients where name = $q$Espaço Luanda$q$ order by created_at limit 1;
  if cid is null then return; end if;
  insert into public.streamline_batches (client_id, month, half, recording_date)
  values (cid, '2026-12-01', 1, '2026-12-09')
  on conflict (client_id, month, half)
    do update set recording_date = coalesce(public.streamline_batches.recording_date, excluded.recording_date)
  returning id into bid;
  if exists (select 1 from public.streamline_plans where batch_id = bid) then return; end if;
  insert into public.streamline_plans (batch_id, recording_time, location, videographer, note, summary, imported)
  values (bid, '08:30', $q$Espaço Luanda, Talatona$q$, $q$Celestino Ndofula$q$, $q$A cozinha grava-se de manhã, enquanto se preparam os pratos, e o bar a seguir.$q$, $q$Nove vídeos curtos, gravados num só dia. Quatro levam quem vê para dentro da cozinha, um mostra a comida como arte, dois põem o bar em destaque, um abre as festas de Natal e outro conta a história de um ingrediente. Juntos, mostram o Espaço Luanda como o sítio onde cada prato e cada bebida são feitos com cuidado.$q$, true)
  returning id into pid;
  insert into public.streamline_plan_videos
    (plan_id, position, link, purpose, subject, account, metric, title, idea, why, needs, description, analysis, status)
  values
    (pid, 1, $q$https://www.instagram.com/reels/Df-u3WPK786/$q$, $q$Festivo$q$, $q$Espaço$q$, $q$Isbua$q$, $q$20,9 mil gostos$q$, $q$Abrir o presente$q$, $q$A câmara começa tapada por papel de embrulho, que se rasga como um presente de Natal, e revela a sala decorada para as festas, com as luzes acesas e as mesas postas.$q$, $q$Toda a gente gosta de abrir um presente, e quem vê fica até ao fim para ver o que está lá dentro. Em dezembro, mostra a casa no seu melhor e dá vontade de marcar o jantar de Natal.$q$, $q$a sala decorada para o Natal, com as luzes acesas e as mesas postas.$q$, $q$A câmara começa tapada por papel de embrulho, que se rasga como um presente de Natal, e revela a sala decorada para as festas, com as luzes acesas e as mesas postas. Precisamos de a sala decorada para o Natal, com as luzes acesas e as mesas postas.$q$, $q$Toda a gente gosta de abrir um presente, e quem vê fica até ao fim para ver o que está lá dentro. Em dezembro, mostra a casa no seu melhor e dá vontade de marcar o jantar de Natal.$q$, 'approved'),
    (pid, 2, $q$https://www.instagram.com/reels/DfCFE5GzQue/$q$, $q$Culinário$q$, $q$Comida$q$, $q$flavourfood.in$q$, $q$1.500 republicações$q$, $q$Do cru ao prato$q$, $q$Um prato limpo, com um ingrediente principal, preparado passo a passo, do cru ao prato. Filmado de um só ângulo, muito perto da comida, sem transições e sem música: só o som real da preparação, quase ASMR.$q$, $q$Sem música, sem efeitos e sempre do mesmo ângulo, nada distrai da comida. O som e os planos muito fechados prendem quem vê do primeiro corte ao prato pronto, e mostram o cuidado em cada passo.$q$, $q$o prato principal da gravação: simples e limpo, com vários passos de preparação e um ingrediente principal que fique bem de perto. Uma tábua escura e luvas pretas ajudam, se houver.$q$, $q$Um prato limpo, com um ingrediente principal, preparado passo a passo, do cru ao prato. Filmado de um só ângulo, muito perto da comida, sem transições e sem música: só o som real da preparação, quase ASMR. Precisamos de o prato principal da gravação: simples e limpo, com vários passos de preparação e um ingrediente principal que fique bem de perto. Uma tábua escura e luvas pretas ajudam, se houver.$q$, $q$Sem música, sem efeitos e sempre do mesmo ângulo, nada distrai da comida. O som e os planos muito fechados prendem quem vê do primeiro corte ao prato pronto, e mostram o cuidado em cada passo.$q$, 'approved'),
    (pid, 3, $q$https://www.instagram.com/reels/Df7UySAAw1C/$q$, $q$Artístico$q$, $q$Bebidas$q$, $q$Nostalji$q$, $q$547 gostos$q$, $q$A abertura$q$, $q$Como a abertura de um filme: o som de uma introdução de cinema enquanto o barman agita o shaker, serve o cocktail e o decora, sempre em planos fechados e escuros, até ao copo pronto de perto.$q$, $q$O som de cinema é uma reviravolta divertida: transforma um simples cocktail numa estreia. Toda a atenção fica no que está no copo, quem vê espera pelo fim, e a bebida pronta é a grande revelação.$q$, $q$1 barman e 1 cocktail decorado, que pode ser só para o vídeo, sem álcool. Gravamos ao balcão do bar.$q$, $q$Como a abertura de um filme: o som de uma introdução de cinema enquanto o barman agita o shaker, serve o cocktail e o decora, sempre em planos fechados e escuros, até ao copo pronto de perto. Precisamos de 1 barman e 1 cocktail decorado, que pode ser só para o vídeo, sem álcool. Gravamos ao balcão do bar.$q$, $q$O som de cinema é uma reviravolta divertida: transforma um simples cocktail numa estreia. Toda a atenção fica no que está no copo, quem vê espera pelo fim, e a bebida pronta é a grande revelação.$q$, 'approved'),
    (pid, 4, $q$https://www.instagram.com/p/DK6jGSmzjOM/$q$, $q$Curiosidade$q$, $q$Comida$q$, $q$Osteria Renata$q$, $q$170 mil gostos$q$, $q$Isto é…$q$, $q$Uma voz explica o que torna especial um ingrediente à vossa escolha, com as palavras a aparecer no ecrã. Por exemplo, o petit gâteau de múcua: "Isto é múcua, o fruto do embondeiro...", enquanto passam o fruto aberto, a massa, o bolo a sair do forno e a colher a abri-lo ao meio.$q$, $q$Quem vê aprende alguma coisa nos primeiros segundos e fica para saber o resto. Contar a história de um só ingrediente faz comentar e dá à casa uma história só sua.$q$, $q$saber qual é o ingrediente ou prato que vos distingue no menu. Se for um dos dois pratos da gravação, não é preciso mais nenhum. Escrevemos o texto com o chef, em 5 minutos.$q$, $q$Uma voz explica o que torna especial um ingrediente à vossa escolha, com as palavras a aparecer no ecrã. Por exemplo, o petit gâteau de múcua: "Isto é múcua, o fruto do embondeiro...", enquanto passam o fruto aberto, a massa, o bolo a sair do forno e a colher a abri-lo ao meio. Precisamos de saber qual é o ingrediente ou prato que vos distingue no menu. Se for um dos dois pratos da gravação, não é preciso mais nenhum. Escrevemos o texto com o chef, em 5 minutos.$q$, $q$Quem vê aprende alguma coisa nos primeiros segundos e fica para saber o resto. Contar a história de um só ingrediente faz comentar e dá à casa uma história só sua.$q$, 'approved'),
    (pid, 5, $q$https://www.instagram.com/reels/DfXFu8JCbYo/$q$, $q$Culinário$q$, $q$Comida$q$, $q$mediterraneanhourrecipes$q$, $q$42 mil gostos$q$, $q$Ainda a crepitar$q$, $q$Um só plano, sem cortes e sem música: um prato acabado de sair do lume, ainda a crepitar, filmado muito de perto. Ouve-se apenas o som do prato quente.$q$, $q$Sem edição, parece real, e é. O som e o vapor dão água na boca, e por ser curto vê-se em repetição. É o vídeo que se envia a um amigo com um "vamos?".$q$, $q$o prato principal, acabado de sair do lume, a crepitar durante alguns segundos.$q$, $q$Um só plano, sem cortes e sem música: um prato acabado de sair do lume, ainda a crepitar, filmado muito de perto. Ouve-se apenas o som do prato quente. Precisamos de o prato principal, acabado de sair do lume, a crepitar durante alguns segundos.$q$, $q$Sem edição, parece real, e é. O som e o vapor dão água na boca, e por ser curto vê-se em repetição. É o vídeo que se envia a um amigo com um "vamos?".$q$, 'approved'),
    (pid, 6, $q$https://www.instagram.com/p/DZjoT0yit7C/$q$, $q$Culinário$q$, $q$Comida$q$, $q$Osteria Renata$q$, $q$186 mil gostos$q$, $q$A arte do processo$q$, $q$Planos de cima, calmos e bonitos, das mãos a trabalhar na cozinha: a carne a ser cortada, a massa a ser moldada, o molho a ser mexido, com o texto "A arte do processo" no ecrã.$q$, $q$Mostra o trabalho que ninguém vê e que faz a diferença no prato. Quem vê o cuidado em cada gesto percebe o valor do que vai comer.$q$, $q$o chef e a cozinha durante a preparação do dia, filmados de cima.$q$, $q$Planos de cima, calmos e bonitos, das mãos a trabalhar na cozinha: a carne a ser cortada, a massa a ser moldada, o molho a ser mexido, com o texto "A arte do processo" no ecrã. Precisamos de o chef e a cozinha durante a preparação do dia, filmados de cima.$q$, $q$Mostra o trabalho que ninguém vê e que faz a diferença no prato. Quem vê o cuidado em cada gesto percebe o valor do que vai comer.$q$, 'approved'),
    (pid, 7, $q$https://www.instagram.com/p/DcrUkQnAYT5/$q$, $q$Artístico$q$, $q$Bebidas$q$, $q$Resto Experience$q$, $q$302 gostos$q$, $q$Gelo a cair$q$, $q$Ecrã dividido em várias bebidas ao balcão do bar. Os cubos de gelo caem em cada copo ao mesmo tempo, com salpicos em câmara lenta. No fim, mostramos os bastidores de como foi feito.$q$, $q$O gelo a cair em câmara lenta é hipnótico e vê-se em repetição. Os bastidores no fim fazem rir e comentar, e mostram as bebidas da casa de forma diferente.$q$, $q$1 pessoa do bar, 3 a 4 bebidas de cores diferentes, que podem ser só para o vídeo, sem álcool, e gelo. Gravamos ao balcão do bar.$q$, $q$Ecrã dividido em várias bebidas ao balcão do bar. Os cubos de gelo caem em cada copo ao mesmo tempo, com salpicos em câmara lenta. No fim, mostramos os bastidores de como foi feito. Precisamos de 1 pessoa do bar, 3 a 4 bebidas de cores diferentes, que podem ser só para o vídeo, sem álcool, e gelo. Gravamos ao balcão do bar.$q$, $q$O gelo a cair em câmara lenta é hipnótico e vê-se em repetição. Os bastidores no fim fazem rir e comentar, e mostram as bebidas da casa de forma diferente.$q$, 'approved'),
    (pid, 8, $q$https://www.instagram.com/p/DVDHiDfAaPy/$q$, $q$Artístico$q$, $q$Comida$q$, $q$Osteria Renata$q$, $q$443 mil gostos$q$, $q$A comida é arte$q$, $q$Planos de pormenor da cozinha e dos pratos, com palavras soltas no ecrã: a textura, a cor, o empratamento. No fim, a mesa cheia de pratos vista de cima e a frase completa: "A comida é arte."$q$, $q$As palavras soltas criam expectativa e quem vê fica até ao fim para ler a frase. Os planos de pormenor e a mesa cheia no fim mostram a comida como algo que vale a pena ver e provar.$q$, $q$o chef e a cozinha durante a preparação, e os pratos da gravação servidos juntos numa mesa, vistos de cima.$q$, $q$Planos de pormenor da cozinha e dos pratos, com palavras soltas no ecrã: a textura, a cor, o empratamento. No fim, a mesa cheia de pratos vista de cima e a frase completa: "A comida é arte." Precisamos de o chef e a cozinha durante a preparação, e os pratos da gravação servidos juntos numa mesa, vistos de cima.$q$, $q$As palavras soltas criam expectativa e quem vê fica até ao fim para ler a frase. Os planos de pormenor e a mesa cheia no fim mostram a comida como algo que vale a pena ver e provar.$q$, 'approved'),
    (pid, 9, $q$https://www.instagram.com/p/DW0GXNFj_fS/$q$, $q$Culinário$q$, $q$Espaço$q$, $q$Picnicka$q$, $q$59,6 mil gostos$q$, $q$Antes de chegar à mesa$q$, $q$O chef ou um garçom pousa os pratos no balcão, um a um. Cada prato fica parado por um instante, a câmara aproxima-se e aparece o nome e os ingredientes no ecrã, antes de seguir para a mesa.$q$, $q$Parar a imagem obriga quem vê a olhar para o detalhe de cada prato. É uma forma bonita e clara de apresentar o menu, prato a prato.$q$, $q$o chef ou 1 garçom, e 2 pratos do menu, pousados no balcão um a um, e os nomes e ingredientes de cada um.$q$, $q$O chef ou um garçom pousa os pratos no balcão, um a um. Cada prato fica parado por um instante, a câmara aproxima-se e aparece o nome e os ingredientes no ecrã, antes de seguir para a mesa. Precisamos de o chef ou 1 garçom, e 2 pratos do menu, pousados no balcão um a um, e os nomes e ingredientes de cada um.$q$, $q$Parar a imagem obriga quem vê a olhar para o detalhe de cada prato. É uma forma bonita e clara de apresentar o menu, prato a prato.$q$, 'approved');
  update public.streamline_plan_videos set approved_at = now(), rewritten_at = now() where plan_id = pid;
end $$;

do $$
declare
  cid uuid;
  bid uuid;
  pid uuid;
begin
  select id into cid from public.streamline_clients where name = $q$Restaurante Bessangana$q$ order by created_at limit 1;
  if cid is null then return; end if;
  insert into public.streamline_batches (client_id, month, half, recording_date)
  values (cid, '2026-12-01', 1, '2026-12-10')
  on conflict (client_id, month, half)
    do update set recording_date = coalesce(public.streamline_batches.recording_date, excluded.recording_date)
  returning id into bid;
  if exists (select 1 from public.streamline_plans where batch_id = bid) then return; end if;
  insert into public.streamline_plans (batch_id, recording_time, location, videographer, note, summary, imported)
  values (bid, '08:30', $q$Bessangana, Ilha de Luanda$q$, $q$Celestino Ndofula$q$, $q$A cozinha grava-se de manhã, enquanto se preparam os pratos.$q$, $q$Oito vídeos curtos, gravados num só dia, da manhã ao pôr do sol. Quatro levam quem vê para dentro da cozinha, dois dão ao espaço e à comida um ar de cinema, um conta a história de um ingrediente e outro chama as reservas de fim de ano. Juntos, mostram o Bessangana como o lugar das ocasiões que marcam, com sabores à altura.$q$, true)
  returning id into pid;
  insert into public.streamline_plan_videos
    (plan_id, position, link, purpose, subject, account, metric, title, idea, why, needs, description, analysis, status)
  values
    (pid, 1, $q$https://www.instagram.com/reels/Ddl4U5iJeN0/$q$, $q$Artístico$q$, $q$Combinação$q$, $q$showmo.films$q$, $q$2.972 gostos$q$, $q$Sabores que marcam$q$, $q$Abre com cortes rápidos de tudo o que filmamos nos outros vídeos: a grelha, o marisco, a cerveja, a sala. Depois abranda e segue um só prato do chef do início ao fim: temperado, virado na grelha, coberto de molho, com o acompanhamento e o empratamento. No fim, acelera outra vez e fecha com o logótipo.$q$, $q$Os cortes rápidos prendem a atenção no primeiro segundo e há sempre um detalhe que escapou, por isso vê-se mais do que uma vez. Abranda na parte que importa, o prato, e é aí que dá fome e vontade de vir comer.$q$, $q$o segundo prato da gravação, preparado do início ao fim, com o acompanhamento. A cerveja filma-se quando for servida a um cliente, e o resto vem dos outros vídeos.$q$, $q$Abre com cortes rápidos de tudo o que filmamos nos outros vídeos: a grelha, o marisco, a cerveja, a sala. Depois abranda e segue um só prato do chef do início ao fim: temperado, virado na grelha, coberto de molho, com o acompanhamento e o empratamento. No fim, acelera outra vez e fecha com o logótipo. Precisamos de o segundo prato da gravação, preparado do início ao fim, com o acompanhamento. A cerveja filma-se quando for servida a um cliente, e o resto vem dos outros vídeos.$q$, $q$Os cortes rápidos prendem a atenção no primeiro segundo e há sempre um detalhe que escapou, por isso vê-se mais do que uma vez. Abranda na parte que importa, o prato, e é aí que dá fome e vontade de vir comer.$q$, 'approved'),
    (pid, 2, $q$https://www.instagram.com/reels/DgXbascRq5G/$q$, $q$Festivo$q$, $q$Combinação$q$, $q$Cork & Crust$q$, $q$5.021 gostos$q$, $q$Queria reservar uma mesa$q$, $q$Uma chamada de reserva, legendada no ecrã, passa os motivos para vir ao Bessangana: "O meu marido foi promovido", "É o jantar de fim de ano", "Faz 50 anos". Por baixo, cerca de 14 planos de pormenor, sempre de perto: uma bebida servida e decorada, o gelo a cair no copo, um prato na grelha, um brinde à mesa. Fecha com o número de reservas.$q$, $q$Os planos fechados dão ao espaço um ar íntimo, como se quem vê já estivesse sentado à mesa. Quem ouve reconhece-se num dos motivos, e em dezembro é o empurrão que falta para reservar.$q$, $q$nada à parte. Os planos são filmados ao longo do dia, durante os outros vídeos e o serviço normal. A chamada é escrita e gravada pela nossa equipa na edição.$q$, $q$Uma chamada de reserva, legendada no ecrã, passa os motivos para vir ao Bessangana: "O meu marido foi promovido", "É o jantar de fim de ano", "Faz 50 anos". Por baixo, cerca de 14 planos de pormenor, sempre de perto: uma bebida servida e decorada, o gelo a cair no copo, um prato na grelha, um brinde à mesa. Fecha com o número de reservas. Precisamos de nada à parte. Os planos são filmados ao longo do dia, durante os outros vídeos e o serviço normal. A chamada é escrita e gravada pela nossa equipa na edição.$q$, $q$Os planos fechados dão ao espaço um ar íntimo, como se quem vê já estivesse sentado à mesa. Quem ouve reconhece-se num dos motivos, e em dezembro é o empurrão que falta para reservar.$q$, 'approved'),
    (pid, 3, $q$https://www.instagram.com/reels/DfXFu8JCbYo/$q$, $q$Culinário$q$, $q$Comida$q$, $q$mediterraneanhourrecipes$q$, $q$42 mil gostos$q$, $q$Ainda a crepitar$q$, $q$Um só plano, sem cortes e sem música: um prato acabado de sair do lume, como o polvo, ainda a crepitar, filmado muito de perto. O chef dá o último toque e ouve-se apenas o som do prato quente.$q$, $q$Sem edição, parece real, e é. O som e o vapor dão água na boca, e por ser curto vê-se em repetição. É o vídeo que se envia a um amigo com um "vamos?".$q$, $q$o prato principal da gravação (o do vídeo 6), a crepitar na frigideira durante alguns segundos, no fim da preparação. Não tem de ser polvo, só tem de dar vontade de comer.$q$, $q$Um só plano, sem cortes e sem música: um prato acabado de sair do lume, como o polvo, ainda a crepitar, filmado muito de perto. O chef dá o último toque e ouve-se apenas o som do prato quente. Precisamos de o prato principal da gravação (o do vídeo 6), a crepitar na frigideira durante alguns segundos, no fim da preparação. Não tem de ser polvo, só tem de dar vontade de comer.$q$, $q$Sem edição, parece real, e é. O som e o vapor dão água na boca, e por ser curto vê-se em repetição. É o vídeo que se envia a um amigo com um "vamos?".$q$, 'approved'),
    (pid, 4, $q$https://www.instagram.com/reel/DRpHxfECLDK/$q$, $q$Culinário$q$, $q$Comida$q$, $q$Matchabeli$q$, $q$24,2 mil gostos$q$, $q$Do pedido ao prato$q$, $q$Câmara parada em frente à janela da cozinha. O chef recebe o talão do pedido, lê-o, prepara o prato com cuidado e pousa-o no balcão, ao lado da campainha. No fim, o prato de perto, pronto a seguir para a mesa.$q$, $q$Mostra o que acontece depois de se fazer um pedido, a parte que o cliente nunca vê: o chef pega no talão, lê-o, emprata com cuidado e serve. É real, do pedido ao prato, e quem vê sente que o seu desejo ganha forma na cozinha.$q$, $q$o chef ao balcão da cozinha, 1 talão de pedido e o prato principal, empratado ali.$q$, $q$Câmara parada em frente à janela da cozinha. O chef recebe o talão do pedido, lê-o, prepara o prato com cuidado e pousa-o no balcão, ao lado da campainha. No fim, o prato de perto, pronto a seguir para a mesa. Precisamos de o chef ao balcão da cozinha, 1 talão de pedido e o prato principal, empratado ali.$q$, $q$Mostra o que acontece depois de se fazer um pedido, a parte que o cliente nunca vê: o chef pega no talão, lê-o, emprata com cuidado e serve. É real, do pedido ao prato, e quem vê sente que o seu desejo ganha forma na cozinha.$q$, 'approved'),
    (pid, 5, $q$https://www.instagram.com/p/DdYuKgsMDjE/$q$, $q$Artístico$q$, $q$Espaço$q$, $q$ottepel_vdnh$q$, $q$7.121 gostos$q$, $q$O caminho até à mesa$q$, $q$A câmara segue colada a um garfo, como se fosse o garfo a entrar no Bessangana: passa a porta, atravessa a sala e o bar, sai para a esplanada e mergulha num prato, que é servido.$q$, $q$Ver o espaço pelos olhos de um garfo é uma reviravolta que prende a atenção logo de início, e quem vê fica até ao fim para saber onde vai parar. Mostra a casa toda e acaba na comida.$q$, $q$a sala, o bar e a esplanada arrumados, filmados quando lá estivermos, e o prato principal, servido numa mesa da esplanada.$q$, $q$A câmara segue colada a um garfo, como se fosse o garfo a entrar no Bessangana: passa a porta, atravessa a sala e o bar, sai para a esplanada e mergulha num prato, que é servido. Precisamos de a sala, o bar e a esplanada arrumados, filmados quando lá estivermos, e o prato principal, servido numa mesa da esplanada.$q$, $q$Ver o espaço pelos olhos de um garfo é uma reviravolta que prende a atenção logo de início, e quem vê fica até ao fim para saber onde vai parar. Mostra a casa toda e acaba na comida.$q$, 'approved'),
    (pid, 6, $q$https://www.instagram.com/reels/DfCFE5GzQue/$q$, $q$Culinário$q$, $q$Comida$q$, $q$flavourfood.in$q$, $q$1.500 republicações$q$, $q$Do cru ao prato$q$, $q$Um prato limpo, com um ingrediente principal, preparado passo a passo, do cru ao prato. Filmado de um só ângulo, muito perto da comida, sem transições e sem música: só o som real da preparação, quase ASMR.$q$, $q$Sem música, sem efeitos e sempre do mesmo ângulo, nada distrai da comida. O som e os planos muito fechados prendem quem vê do primeiro corte ao prato pronto, e mostram o cuidado em cada passo.$q$, $q$o prato principal da gravação: à escolha da cozinha, simples e limpo, com vários passos de preparação e um ingrediente principal que fique bem de perto. É o mesmo prato dos vídeos 3, 4 e 5. Uma tábua escura e luvas pretas ajudam, se houver.$q$, $q$Um prato limpo, com um ingrediente principal, preparado passo a passo, do cru ao prato. Filmado de um só ângulo, muito perto da comida, sem transições e sem música: só o som real da preparação, quase ASMR. Precisamos de o prato principal da gravação: à escolha da cozinha, simples e limpo, com vários passos de preparação e um ingrediente principal que fique bem de perto. É o mesmo prato dos vídeos 3, 4 e 5. Uma tábua escura e luvas pretas ajudam, se houver.$q$, $q$Sem música, sem efeitos e sempre do mesmo ângulo, nada distrai da comida. O som e os planos muito fechados prendem quem vê do primeiro corte ao prato pronto, e mostram o cuidado em cada passo.$q$, 'approved'),
    (pid, 7, $q$https://www.instagram.com/p/DK6jGSmzjOM/$q$, $q$Curiosidade$q$, $q$Comida$q$, $q$Osteria Renata$q$, $q$170 mil gostos$q$, $q$Isto é…$q$, $q$Uma voz explica o que torna especial um ingrediente à vossa escolha, com as palavras a aparecer no ecrã. Por exemplo, o petit gâteau de múcua: "Isto é múcua, o fruto do embondeiro...", enquanto passam o fruto aberto, a massa, o bolo a sair do forno e a colher a abri-lo ao meio.$q$, $q$Quem vê aprende alguma coisa nos primeiros segundos e fica para saber o resto. Contar a história de um só ingrediente faz comentar e dá à casa uma história só sua.$q$, $q$saber qual é o ingrediente ou prato que vos distingue no menu. Se for um dos dois pratos da gravação, não é preciso mais nenhum. Escrevemos o texto com o chef, em 5 minutos.$q$, $q$Uma voz explica o que torna especial um ingrediente à vossa escolha, com as palavras a aparecer no ecrã. Por exemplo, o petit gâteau de múcua: "Isto é múcua, o fruto do embondeiro...", enquanto passam o fruto aberto, a massa, o bolo a sair do forno e a colher a abri-lo ao meio. Precisamos de saber qual é o ingrediente ou prato que vos distingue no menu. Se for um dos dois pratos da gravação, não é preciso mais nenhum. Escrevemos o texto com o chef, em 5 minutos.$q$, $q$Quem vê aprende alguma coisa nos primeiros segundos e fica para saber o resto. Contar a história de um só ingrediente faz comentar e dá à casa uma história só sua.$q$, 'approved'),
    (pid, 8, $q$https://www.instagram.com/reels/DgJ9oTYqr0e/$q$, $q$Culinário$q$, $q$Comida$q$, $q$Backyard Food Club$q$, $q$2.336 gostos$q$, $q$A arte da cozinha$q$, $q$Cartões pretos com uma palavra escrita à mão, "A", "arte", "da", "cozinha", entre planos rápidos da cozinha: o chef no vapor, a chama na frigideira, o empratamento ao pormenor. No fim, os pratos prontos numa mesa da sala.$q$, $q$As palavras soltas criam expectativa e quem vê quer chegar ao fim da frase. Quem vê o cuidado na cozinha percebe porque vale a pena sentar-se à mesa.$q$, $q$o chef e a cozinha em ação, gravados durante os outros vídeos, e os 2 pratos da gravação, servidos numa mesa.$q$, $q$Cartões pretos com uma palavra escrita à mão, "A", "arte", "da", "cozinha", entre planos rápidos da cozinha: o chef no vapor, a chama na frigideira, o empratamento ao pormenor. No fim, os pratos prontos numa mesa da sala. Precisamos de o chef e a cozinha em ação, gravados durante os outros vídeos, e os 2 pratos da gravação, servidos numa mesa.$q$, $q$As palavras soltas criam expectativa e quem vê quer chegar ao fim da frase. Quem vê o cuidado na cozinha percebe porque vale a pena sentar-se à mesa.$q$, 'approved');
  update public.streamline_plan_videos set approved_at = now(), rewritten_at = now() where plan_id = pid;
end $$;
