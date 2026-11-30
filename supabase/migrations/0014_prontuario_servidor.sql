-- Revisão da Fase 3: autor e datas do prontuário vêm do servidor, não do cliente.

-- Adendo: o autor é quem está logado e a data é a da gravação.
create function public.fixar_insercao_adendo() returns trigger
language plpgsql as $$
begin
  new.autor_id := auth.uid();
  new.criado_em := now();
  return new;
end;
$$;
create trigger adendos_fixar before insert on public.adendos
for each row execute function public.fixar_insercao_adendo();

-- Evolução: criada_em e atualizado_em de um insert são os da gravação (a ordem do prontuário não se antedata).
create or replace function public.proteger_evolucao() returns trigger
language plpgsql as $$
begin
  if tg_op = 'UPDATE' and old.assinada_em is not null then
    raise exception 'Evolução assinada não pode ser alterada' using errcode = 'P0001';
  end if;
  if tg_op = 'INSERT' then
    new.criado_em := now();
    new.atualizado_em := now();
  end if;
  if new.assinada_em is not null then
    new.assinada_em := now();
    new.assinada_por := auth.uid();
  else
    new.assinada_por := null;
  end if;
  return new;
end;
$$;
