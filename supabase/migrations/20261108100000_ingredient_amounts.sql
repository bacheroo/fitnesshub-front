-- Peso o volumen de los ingredientes que se miden por piezas (unidad, rebanada, cucharada…),
-- para mostrar los gramos exactos al adaptar una receta y la pieza como aproximación.
-- Se guarda en cada ingrediente del JSON: {"name", "quantity", "amount", "unit"}.
-- Valores de referencia para la parte comestible.

with m (recipe, ingredient, amount, unit) as (
  values
    ('Avena con plátano y yogur', 'Plátano', 120, 'g'),
    ('Bowl de quinoa, garbanzos y verduras', 'Aceite de oliva', 10, 'g'),
    ('Crema de calabaza y pavo', 'Puerro', 150, 'g'),
    ('Crema de calabaza y pavo', 'Aceite de oliva', 10, 'g'),
    ('Fruta y almendras', 'Manzana', 150, 'g'),
    ('Lentejas estofadas con verduras', 'Zanahoria', 80, 'g'),
    ('Lentejas estofadas con verduras', 'Pimiento', 75, 'g'),
    ('Lentejas estofadas con verduras', 'Cebolla', 75, 'g'),
    ('Lentejas estofadas con verduras', 'Aceite de oliva', 10, 'g'),
    ('Merluza con ensalada', 'Aceite de oliva', 10, 'g'),
    ('Pasta integral con atún y tomate', 'Atún al natural', 80, 'g'),
    ('Pasta integral con atún y tomate', 'Aceite de oliva', 5, 'g'),
    ('Pollo a la plancha con arroz y verduras', 'Aceite de oliva', 10, 'g'),
    ('Revuelto de tofu y verduras', 'Calabacín', 125, 'g'),
    ('Revuelto de tofu y verduras', 'Aceite de oliva', 10, 'g'),
    ('Salmón al horno con patata', 'Limón', 50, 'g'),
    ('Tortilla de claras con espinacas', 'Huevo', 55, 'g'),
    ('Tortilla de claras con espinacas', 'Aceite de oliva', 5, 'g'),
    ('Tostadas de huevo y aguacate', 'Pan integral', 60, 'g'),
    ('Tostadas de huevo y aguacate', 'Huevo', 110, 'g'),
    ('Tostadas de huevo y aguacate', 'Aguacate', 80, 'g'),
    ('Wrap integral de pollo', 'Tortilla integral', 60, 'g'),
    ('Yogur griego con nueces', 'Miel', 7, 'g')
)
update public.recipes r
set ingredients = (
  select jsonb_agg(
    case when m.amount is null then x.e else x.e || jsonb_build_object('amount', m.amount, 'unit', m.unit) end
    order by x.ord
  )
  from jsonb_array_elements(r.ingredients) with ordinality as x (e, ord)
  left join m on m.recipe = r.name and m.ingredient = x.e ->> 'name'
)
where r.owner_id is null and r.name in (select recipe from m);
