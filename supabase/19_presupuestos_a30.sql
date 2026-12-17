-- =====================================================================
--  330 - Presupuestos: tipologías de la Línea A30 New (Aluar, catálogo 2016)
--  Sacado de las tablas "Dimensión de corte de perfiles" del catálogo.
--  Cada tabla tiene columnas (una por tipología) con la cantidad de cada perfil.
--  Filas: [cantidades por columna], perfil simple, perfil DVH, descripción, medida, corte, tipo
--  tipo: n normal · p premarco · m mosquitero · o opcional · c contravidrio (* = se replantea)
--  Correcciones de erratas del catálogo:
--   - Puerta de rebatir 1 hoja: la hoja H-42 / A-74 va con marco 6040 y H-29 / A-47 con marco
--     6055/6059 (en la tabla de 1 hoja la columna está corrida; la de 2 hojas lo confirma).
--   - Ventana de abrir 2 hojas recta: zócalo y cabezal de hoja es 6054 (el catálogo dice 6055).
--   - Puerta vaivén 1 hoja: zócalo y cabezal de hoja = 2 (el catálogo dice 1).
--   - Puerta corrediza 4 hojas: mosquitero con (A/4)+25 (no la fila de (A/2)+10).
--  Ejecutar después de 18. Idempotente (no pisa cambios: solo agrega lo que falta).
-- =====================================================================
do $seed$
declare
  cat_id bigint;
  spec jsonb := $json$
{
 "tablas": {
  "CORR": [
   [[2,2,2,2],"6066",null,"Jambas premarco","H+37","45-45","p"],
   [[2,2,2,2],"6066",null,"Dintel y umbral premarco","A+37","45-45","p"],
   [[2,0,2,0],"6206",null,"Jambas tapa premarco","H+54","45-45","p"],
   [[2,0,2,0],"6206",null,"Dintel y umbral tapa premarco","A+54","45-45","p"],
   [[0,2,0,2],"6206",null,"Jambas tapa premarco (según nivel de piso)","H+54","45-90","p"],
   [[0,1,0,1],"6206",null,"Dintel tapa premarco","A+54","45-45","p"],
   [[2,2,2,2],"6036",null,"Jambas marco","H","90-90","n"],
   [[2,2,2,2],"6037",null,"Umbral y dintel marco","A-45","90-90","n"],
   [[2,2,4,4],"6034","6071","Parante lateral hoja","H-86","90-90","n"],
   [[2,2,4,4],"6035","6072","Parante central hoja","H-86","90-90","n"],
   [[4,2,0,0],"6061","6073","Zócalo y cabezal hoja","(A/2)-14","90-90","n"],
   [[0,2,0,0],"6062","6074","Zócalo alto hoja","(A/2)-14","90-90","n"],
   [[0,2,0,0],"5996","5997","Travesaño hoja","(A/2)-96","90-90","n"],
   [[0,0,8,4],"6061","6073","Zócalo y cabezal hoja","(A/4)+1","90-90","n"],
   [[0,0,0,4],"6062","6074","Zócalo alto hoja","(A/4)+1","90-90","n"],
   [[0,0,0,4],"5996","5997","Travesaño hoja","(A/4)-81","90-90","n"],
   [[0,0,1,1],"5965",null,"Encuentro de 4 hojas","H-86","90-90","n"],
   [[2,0,4,0],"6255",null,"Jambas mosquitero","H-96","45-45","m"],
   [[2,0,0,0],"6255",null,"Zócalo y cabezal mosquitero","(A/2)+10","45-45","m"],
   [[0,0,4,0],"6255",null,"Zócalo y cabezal mosquitero","(A/4)+25","45-45","m"],
   [[0,2,0,4],"6038",null,"Jambas mosquitero","H-96","45-45","m"],
   [[0,2,0,0],"6038",null,"Zócalo y cabezal mosquitero","(A/2)+10","45-45","m"],
   [[0,0,0,4],"6038",null,"Zócalo y cabezal mosquitero","(A/4)+25","45-45","m"],
   [[0,1,0,0],"6265",null,"Travesaño mosquitero","(A/2)-56","90-90","m"],
   [[0,0,0,2],"6265",null,"Travesaño mosquitero","(A/4)-8","90-90","m"],
   [[2,2,2,2],"6039",null,"Tope mosquitero","H-109","90-90","m"]
  ],
  "CORR3": [
   [[2,0],"6079",null,"Jambas premarco","H+37","45-45","p"],
   [[2,0],"6079",null,"Dintel y umbral premarco","A+37","45-45","p"],
   [[2,0],"6206",null,"Jambas tapa premarco","H+54","45-45","p"],
   [[2,0],"6206",null,"Dintel y umbral tapa premarco","A+54","45-45","p"],
   [[0,2],"6206",null,"Jambas tapa premarco (según nivel de piso)","H+54","45-90","p"],
   [[0,1],"6206",null,"Dintel tapa premarco","A+54","45-45","p"],
   [[2,2],"6080",null,"Jambas marco","H","90-90","n"],
   [[2,2],"6081",null,"Umbral y dintel marco","A-47","90-90","n"],
   [[2,2],"6034","6071","Parante lateral hoja","H-88","90-90","n"],
   [[3,3],"6035","6072","Parante central hoja","H-88","90-90","n"],
   [[1,1],"6083","6082","Parante central tercer hoja","H-88","90-90","n"],
   [[4,2],"6061","6073","Zócalo y cabezal (hojas laterales)","(A/3)+7","90-90","n"],
   [[2,1],"6061","6073","Zócalo y cabezal (hoja central)","(A/3)+21","90-90","n"],
   [[0,2],"6062","6074","Zócalo alto (hojas laterales)","(A/3)+7","90-90","n"],
   [[0,1],"6062","6074","Zócalo alto (hoja central)","(A/3)+21","90-90","n"],
   [[0,3],"5996","5997","Travesaño hoja","(A/3)-75","90-90","n"],
   [[2,0],"6255",null,"Jambas mosquitero","H-98","45-45","m"],
   [[2,0],"6255",null,"Zócalo y cabezal mosquitero","(2A/3)-12","45-45","m"],
   [[0,2],"6038",null,"Jambas mosquitero","H-98","45-45","m"],
   [[0,2],"6038",null,"Zócalo y cabezal mosquitero","(2A/3)-12","45-45","m"],
   [[0,1],"6265",null,"Travesaño mosquitero","(2A/3)-78","90-90","m"],
   [[0,2],"6039",null,"Tope mosquitero","H-111","90-90","m"]
  ],
  "ABRIR": [
   [[2,2,2,2,2,2,2,2],"6066",null,"Jambas premarco","H+37","45-45","p"],
   [[2,2,2,2,2,2,2,2],"6066",null,"Dintel y umbral premarco","A+37","45-45","p"],
   [[2,2,2,2,2,2,2,2],"6206",null,"Jambas tapa premarco","H+54","45-45","p"],
   [[2,2,2,2,2,2,2,2],"6206",null,"Dintel y umbral tapa premarco","A+54","45-45","p"],
   [[2,2,0,0,2,2,0,0],"6051",null,"Jambas marco","H","45-45","n"],
   [[2,2,0,0,2,2,0,0],"6051",null,"Umbral y dintel marco","A","45-45","n"],
   [[0,0,2,0,0,0,2,0],"6055",null,"Jambas marco","H","45-45","n"],
   [[0,0,2,0,0,0,2,0],"6055",null,"Umbral y dintel marco","A","45-45","n"],
   [[0,0,0,2,0,0,0,2],"6059",null,"Jambas marco","H","45-45","n"],
   [[0,0,0,2,0,0,0,2],"6059",null,"Umbral y dintel marco","A","45-45","n"],
   [[2,0,2,0,4,0,4,0],"6052",null,"Jambas hoja","H-47","45-45","n"],
   [[2,0,2,0,0,0,0,0],"6052",null,"Zócalo y cabezal hoja","A-47","45-45","n"],
   [[0,0,0,0,4,0,4,0],"6052",null,"Zócalo y cabezal hoja","(A/2)-26","45-45","n"],
   [[0,2,0,2,0,4,0,4],"6054",null,"Jambas hoja","H-47","45-45","n"],
   [[0,2,0,2,0,0,0,0],"6054",null,"Zócalo y cabezal hoja","A-47","45-45","n"],
   [[0,0,0,0,0,4,0,4],"6054",null,"Zócalo y cabezal hoja","(A/2)-26","45-45","n"],
   [[0,0,0,0,1,1,1,1],"6053",null,"Encuentro central","H-112","90-90","n"],
   [[4,0,4,0,8,0,8,0],"6047","6048","Contravidrio curvo","*","45-45","c"],
   [[0,4,0,4,0,8,0,8],"6045","6046","Contravidrio recto","*","90-90","c"]
  ],
  "DESPL": [
   [[2,2],"6066",null,"Jambas premarco","H+37","45-45","p"],
   [[2,2],"6066",null,"Dintel y umbral premarco","A+37","45-45","p"],
   [[2,2],"6206",null,"Jambas tapa premarco","H+54","45-45","p"],
   [[2,2],"6206",null,"Dintel y umbral tapa premarco","A+54","45-45","p"],
   [[2,2],"6057",null,"Jambas marco","H","45-45","n"],
   [[2,2],"6057",null,"Umbral y dintel marco","A","45-45","n"],
   [[2,0],"6056",null,"Jambas hoja","H-43","45-45","n"],
   [[2,0],"6056",null,"Zócalo y cabezal hoja","A-43","45-45","n"],
   [[0,2],"6058",null,"Jambas hoja","H-43","45-45","n"],
   [[0,2],"6058",null,"Zócalo y cabezal hoja","A-43","45-45","n"],
   [[4,0],"6047","6048","Contravidrio curvo","*","45-45","c"],
   [[0,4],"6045","6046","Contravidrio recto","*","90-90","c"]
  ],
  "PUERTA": [
   [[2,2,2,2,2,2,2,2],"6066",null,"Jambas premarco","H+19","45-90","p"],
   [[1,1,1,1,1,1,1,1],"6066",null,"Dintel premarco","A+37","45-45","p"],
   [[2,2,2,2,2,2,2,2],"6206",null,"Jambas tapa premarco","H+27","45-45","p"],
   [[1,1,1,1,1,1,1,1],"6206",null,"Dintel tapa premarco","A+54","45-45","p"],
   [[2,2,0,0,2,2,0,0],"6040",null,"Jambas marco","H","45-90","n"],
   [[1,1,0,0,1,1,0,0],"6040",null,"Dintel marco","A","45-45","n"],
   [[0,0,2,0,0,0,2,0],"6055",null,"Jambas marco","H","45-90","n"],
   [[0,0,1,0,0,0,1,0],"6055",null,"Dintel marco","A","45-45","n"],
   [[0,0,0,2,0,0,0,2],"6059",null,"Jambas marco","H","45-90","n"],
   [[0,0,0,1,0,0,0,1],"6059",null,"Dintel marco","A","45-45","n"],
   [[2,2,0,0,4,4,0,0],"6041",null,"Jambas hoja","H-42","45-90","n"],
   [[1,1,0,0,0,0,0,0],"6041",null,"Cabezal hoja","A-74","45-45","n"],
   [[1,1,0,0,0,0,0,0],"6043",null,"Zócalo alto hoja","A-228","90-90","n"],
   [[1,1,0,0,0,0,0,0],"6042",null,"Travesaño hoja (opcional)","A-228","90-90","o"],
   [[0,0,0,0,2,2,0,0],"6041",null,"Cabezal hoja","(A/2)-40","45-45","n"],
   [[0,0,0,0,2,2,0,0],"6043",null,"Zócalo alto hoja","(A/2)-193","90-90","n"],
   [[0,0,0,0,2,2,0,0],"6042",null,"Travesaño hoja (opcional)","(A/2)-193","90-90","o"],
   [[0,0,2,2,0,0,4,4],"6041",null,"Jambas hoja","H-29","45-90","n"],
   [[0,0,1,1,0,0,0,0],"6041",null,"Cabezal hoja","A-47","45-45","n"],
   [[0,0,1,1,0,0,0,0],"6043",null,"Zócalo alto hoja","A-201","90-90","n"],
   [[0,0,1,1,0,0,0,0],"6042",null,"Travesaño hoja (opcional)","A-201","90-90","o"],
   [[0,0,0,0,0,0,2,2],"6041",null,"Cabezal hoja","(A/2)-26","45-45","n"],
   [[0,0,0,0,0,0,2,2],"6043",null,"Zócalo alto hoja","(A/2)-180","90-90","n"],
   [[0,0,0,0,0,0,2,2],"6042",null,"Travesaño hoja (opcional)","(A/2)-180","90-90","o"],
   [[0,0,0,0,1,1,0,0],"6044",null,"Encuentro central","H-75","90-90","n"],
   [[0,0,0,0,0,0,1,1],"6044",null,"Encuentro central","H-61","90-90","n"],
   [[4,0,4,0,8,0,8,0],"6050",null,"Contravidrio curvo exterior","*","45-45","c"],
   [[0,4,0,4,0,8,0,8],"6049",null,"Contravidrio recto exterior","*","90-90","c"],
   [[4,0,4,0,8,0,8,0],"6047","6048","Contravidrio curvo","*","45-45","c"],
   [[0,4,0,4,0,8,0,8],"6045","6046","Contravidrio recto","*","90-90","c"]
  ],
  "VAIVEN": [
   [[2,2,2,2],"6066",null,"Jambas premarco","H+19","45-90","p"],
   [[1,1,1,1],"6066",null,"Dintel premarco","A+37","45-45","p"],
   [[2,2,2,2],"6206",null,"Jambas tapa premarco","H+27","45-45","p"],
   [[1,1,1,1],"6206",null,"Dintel tapa premarco","A+54","45-45","p"],
   [[2,2,2,2],"6076",null,"Jambas marco","H","45-90","n"],
   [[1,1,1,1],"6076",null,"Dintel marco","A","45-45","n"],
   [[2,2,4,4],"6075",null,"Jambas hoja","H-71","45-45","n"],
   [[2,2,0,0],"6075",null,"Zócalo y cabezal hoja","A-124","45-45","n"],
   [[1,1,0,0],"6042",null,"Complemento zócalo alto hoja","A-266","90-90","n"],
   [[1,1,0,0],"6042",null,"Travesaño hoja (opcional)","A-266","90-90","o"],
   [[2,2,2,2],"6077",null,"Complemento vertical marco","H-33","45-90","n"],
   [[1,1,1,1],"6077",null,"Complemento horizontal marco","A-66","45-45","n"],
   [[2,2,4,4],"6077",null,"Complemento vertical hoja","H-63","45-45","n"],
   [[2,2,0,0],"6077",null,"Complemento horizontal hoja","A-116","45-45","n"],
   [[0,0,4,4],"6077",null,"Complemento horizontal hoja","(A/2)-62","45-45","n"],
   [[0,0,4,4],"6075",null,"Zócalo y cabezal hoja","(A/2)-70","45-45","n"],
   [[0,0,2,2],"6042",null,"Complemento zócalo alto hoja","(A/2)-212","90-90","n"],
   [[0,0,2,2],"6042",null,"Travesaño hoja (opcional)","(A/2)-212","90-90","o"],
   [[4,0,8,0],"6050",null,"Contravidrio curvo exterior","*","45-45","c"],
   [[0,4,0,8],"6049",null,"Contravidrio recto exterior","*","90-90","c"],
   [[4,0,8,0],"6047","6048","Contravidrio curvo","*","45-45","c"],
   [[0,4,0,8],"6045","6046","Contravidrio recto","*","90-90","c"]
  ],
  "PF": [
   [[2,2],"6066",null,"Jambas premarco","H+37","45-45","p"],
   [[2,2],"6066",null,"Dintel y umbral premarco","A+37","45-45","p"],
   [[2,2],"6206",null,"Jambas tapa premarco","H+54","45-45","p"],
   [[2,2],"6206",null,"Dintel y umbral tapa premarco","A+54","45-45","p"],
   [[2,0],"6055",null,"Jambas paño fijo","H","45-45","n"],
   [[2,0],"6055",null,"Umbral y dintel paño fijo","A","45-45","n"],
   [[0,2],"6059",null,"Jambas paño fijo","H","45-45","n"],
   [[0,2],"6059",null,"Umbral y dintel paño fijo","A","45-45","n"],
   [[4,0],"6047","6048","Contravidrio curvo","*","45-45","c"],
   [[0,4],"6045","6046","Contravidrio recto","*","90-90","c"],
   [[1,1],"6060",null,"Travesaño vertical (opcional)","H-59","90-90","o"],
   [[1,1],"6060",null,"Travesaño horizontal (opcional)","A-59","90-90","o"]
  ]
 },
 "tipologias": [
  ["VC",  "Ventana corrediza 2 hojas", "corrediza", 2, "CORR", 0],
  ["PC",  "Puerta corrediza 2 hojas",  "corrediza", 2, "CORR", 1],
  ["VC3", "Ventana corrediza 3 hojas", "corrediza", 3, "CORR3", 0],
  ["PC3", "Puerta corrediza 3 hojas",  "corrediza", 3, "CORR3", 1],
  ["VC4", "Ventana corrediza 4 hojas", "corrediza", 4, "CORR", 2],
  ["PC4", "Puerta corrediza 4 hojas",  "corrediza", 4, "CORR", 3],
  ["VACC-1", "Ventana de abrir 1 hoja · hoja curva · marco común",        "abrir", 1, "ABRIR", 0],
  ["VACR-1", "Ventana de abrir 1 hoja · hoja recta · marco común",        "abrir", 1, "ABRIR", 1],
  ["VAEC-1", "Ventana de abrir 1 hoja · hoja curva · marco de paño fijo", "abrir", 1, "ABRIR", 2],
  ["VAER-1", "Ventana de abrir 1 hoja · hoja recta · marco de paño fijo", "abrir", 1, "ABRIR", 3],
  ["VACC-2", "Ventana de abrir 2 hojas · hoja curva · marco común",        "abrir", 2, "ABRIR", 4],
  ["VACR-2", "Ventana de abrir 2 hojas · hoja recta · marco común",        "abrir", 2, "ABRIR", 5],
  ["VAEC-2", "Ventana de abrir 2 hojas · hoja curva · marco de paño fijo", "abrir", 2, "ABRIR", 6],
  ["VAER-2", "Ventana de abrir 2 hojas · hoja recta · marco de paño fijo", "abrir", 2, "ABRIR", 7],
  ["VDC", "Ventana desplazable (proyectante) · curva", "desplazable", 1, "DESPL", 0],
  ["VDR", "Ventana desplazable (proyectante) · recta", "desplazable", 1, "DESPL", 1],
  ["PRCC-1", "Puerta de rebatir 1 hoja · curva · marco de puerta",     "puerta", 1, "PUERTA", 0],
  ["PRCR-1", "Puerta de rebatir 1 hoja · recta · marco de puerta",     "puerta", 1, "PUERTA", 1],
  ["PREC-1", "Puerta de rebatir 1 hoja · curva · marco de paño fijo",  "puerta", 1, "PUERTA", 2],
  ["PRER-1", "Puerta de rebatir 1 hoja · recta · marco de paño fijo",  "puerta", 1, "PUERTA", 3],
  ["PRCC-2", "Puerta de rebatir 2 hojas · curva · marco de puerta",    "puerta", 2, "PUERTA", 4],
  ["PRCR-2", "Puerta de rebatir 2 hojas · recta · marco de puerta",    "puerta", 2, "PUERTA", 5],
  ["PREC-2", "Puerta de rebatir 2 hojas · curva · marco de paño fijo", "puerta", 2, "PUERTA", 6],
  ["PRER-2", "Puerta de rebatir 2 hojas · recta · marco de paño fijo", "puerta", 2, "PUERTA", 7],
  ["PVBC-1", "Puerta vaivén 1 hoja · curva",  "vaiven", 1, "VAIVEN", 0],
  ["PVBR-1", "Puerta vaivén 1 hoja · recta",  "vaiven", 1, "VAIVEN", 1],
  ["PVBC-2", "Puerta vaivén 2 hojas · curva", "vaiven", 2, "VAIVEN", 2],
  ["PVBR-2", "Puerta vaivén 2 hojas · recta", "vaiven", 2, "VAIVEN", 3],
  ["PFC", "Paño fijo · contravidrio curvo", "pano_fijo", 1, "PF", 0],
  ["PFR", "Paño fijo · contravidrio recto", "pano_fijo", 1, "PF", 1]
 ]
}
$json$;
  t jsonb; r jsonb; tid bigint; i int; ord int := 0; q int;
begin
  select id into cat_id from public.catalogos where nombre = 'Línea A30 New';
  if cat_id is null then raise exception 'No existe la carpeta Línea A30 New en Catálogos'; end if;

  for t in select * from jsonb_array_elements(spec->'tipologias') loop
    ord := ord + 1;
    insert into public.presup_tipologias (catalogo_id, codigo, nombre, grupo, hojas, orden)
    values (cat_id, t->>0, t->>1, t->>2, (t->>3)::int, ord)
    on conflict (catalogo_id, codigo) do nothing
    returning id into tid;
    continue when tid is null;          -- ya estaba: no se toca
    i := 0;
    for r in select * from jsonb_array_elements(spec->'tablas'->(t->>4)) loop
      i := i + 1;
      q := (r->0->((t->>5)::int))::int;
      continue when q is null or q = 0;
      insert into public.presup_tipologia_perfiles
        (tipologia_id, orden, cantidad, perfil, perfil_dvh, descripcion, formula, corte, tipo)
      values (tid, i, q, r->>1, nullif(r->>2, ''), r->>3, r->>4, r->>5,
              case r->>6 when 'p' then 'premarco' when 'm' then 'mosquitero'
                         when 'o' then 'opcional' when 'c' then 'contravidrio' else 'normal' end);
    end loop;
  end loop;
end $seed$;

select t.codigo, t.nombre, count(p.id) as perfiles
  from public.presup_tipologias t left join public.presup_tipologia_perfiles p on p.tipologia_id = t.id
 group by t.id order by t.orden;
