-- Datos iniciales: los locales que ya estaban en la app (quedan aprobados).

insert into public.businesses (id, name, description, image, schedule, open_hour, close_hour, delivery_time, status, sort) values ('don-buguer', 'Don Buguer', 'Fast food: hamburguesas, salchipapas y combos.', '/restaurantes/don-buguer.jpg', 'Lun a Dom · 12:00 – 22:00', '12:00', '22:00', '25-35 min', 'aprobado', 10) on conflict (id) do nothing;
insert into public.dishes (business_id, name, description, price, category, image, sort) values ('don-buguer', 'Buguer Clásica', 'Carne a la plancha, queso, lechuga, tomate y salsa de la casa.', 3, 'Hamburguesas', '', 10);
insert into public.dishes (business_id, name, description, price, category, image, sort) values ('don-buguer', 'Buguer Doble', 'Doble carne, doble queso y tocino.', 4.5, 'Hamburguesas', '', 20);
insert into public.dishes (business_id, name, description, price, category, image, sort) values ('don-buguer', 'Salchipapa', 'Papas fritas con salchicha y salsas.', 2.5, 'Hamburguesas', '', 30);
insert into public.dishes (business_id, name, description, price, category, image, sort) values ('don-buguer', 'Combo Don Buguer', 'Buguer clásica + papas + cola personal.', 5, 'Hamburguesas', '', 40);
insert into public.dishes (business_id, name, description, price, category, image, sort) values ('don-buguer', 'Cola Personal', 'Botella de 500 ml bien fría.', 1, 'Bebidas', '', 50);

insert into public.businesses (id, name, description, image, schedule, open_hour, close_hour, delivery_time, status, sort) values ('burger-express', 'Burger Express', 'Hamburguesas a la parrilla, papas y combos.', '', 'Lun a Dom · 12:00 – 23:00', '12:00', '23:00', '25-35 min', 'aprobado', 20) on conflict (id) do nothing;
insert into public.dishes (business_id, name, description, price, category, image, sort) values ('burger-express', 'Hamburguesa Clásica', 'Carne de res 120 g, queso, lechuga, tomate y salsa de la casa.', 3.5, 'Hamburguesas', '', 10);
insert into public.dishes (business_id, name, description, price, category, image, sort) values ('burger-express', 'Doble Queso', 'Doble carne, doble queso cheddar, cebolla caramelizada.', 5.25, 'Hamburguesas', '', 20);
insert into public.dishes (business_id, name, description, price, category, image, sort) values ('burger-express', 'Hamburguesa BBQ', 'Carne, tocino crocante, aros de cebolla y salsa BBQ.', 4.75, 'Hamburguesas', '', 30);
insert into public.dishes (business_id, name, description, price, category, image, sort) values ('burger-express', 'Papas Fritas Grandes', 'Papas crocantes con sal de la casa.', 1.75, 'Hamburguesas', '', 40);
insert into public.dishes (business_id, name, description, price, category, image, sort) values ('burger-express', 'Cola Personal', 'Botella de 500 ml bien fría.', 1, 'Bebidas', '', 50);

insert into public.businesses (id, name, description, image, schedule, open_hour, close_hour, delivery_time, status, sort) values ('pollos-don-pepe', 'Pollos Don Pepe', 'Pollo asado al carbón y broaster crujiente.', '', 'Mar a Dom · 11:00 – 22:00', '11:00', '22:00', '30-40 min', 'aprobado', 30) on conflict (id) do nothing;
insert into public.dishes (business_id, name, description, price, category, image, sort) values ('pollos-don-pepe', '1/4 Pollo Asado', 'Con papas fritas, ensalada y ají de la casa.', 3.75, 'Pollo', '', 10);
insert into public.dishes (business_id, name, description, price, category, image, sort) values ('pollos-don-pepe', '1/2 Pollo Asado', 'Con papas fritas, arroz, ensalada y ají.', 7, 'Pollo', '', 20);
insert into public.dishes (business_id, name, description, price, category, image, sort) values ('pollos-don-pepe', 'Combo Broaster', '2 presas de pollo broaster con papas y cola.', 4.5, 'Pollo', '', 30);
insert into public.dishes (business_id, name, description, price, category, image, sort) values ('pollos-don-pepe', 'Alitas BBQ (8 u.)', 'Alitas bañadas en salsa BBQ con papas.', 5.5, 'Pollo', '', 40);
insert into public.dishes (business_id, name, description, price, category, image, sort) values ('pollos-don-pepe', 'Limonada Natural', 'Vaso grande de limonada recién hecha.', 1.25, 'Bebidas', '', 50);

insert into public.businesses (id, name, description, image, schedule, open_hour, close_hour, delivery_time, status, sort) values ('la-sazon-de-casa', 'La Sazón de Casa', 'Comida típica ecuatoriana hecha como en casa.', '', 'Lun a Sáb · 07:00 – 16:00', '07:00', '16:00', '20-30 min', 'aprobado', 40) on conflict (id) do nothing;
insert into public.dishes (business_id, name, description, price, category, image, sort) values ('la-sazon-de-casa', 'Encebollado', 'Caldo de albacora con yuca, cebolla curtida y chifles.', 3.5, 'Comida Típica', '', 10);
insert into public.dishes (business_id, name, description, price, category, image, sort) values ('la-sazon-de-casa', 'Seco de Pollo', 'Con arroz, maduro frito y ensalada.', 4, 'Comida Típica', '', 20);
insert into public.dishes (business_id, name, description, price, category, image, sort) values ('la-sazon-de-casa', 'Bolón Mixto', 'Bolón de verde con queso y chicharrón, con huevo frito.', 2.75, 'Comida Típica', '', 30);
insert into public.dishes (business_id, name, description, price, category, image, sort) values ('la-sazon-de-casa', 'Fritada', 'Fritada de chancho con mote, maduro y tostado.', 5, 'Comida Típica', '', 40);
insert into public.dishes (business_id, name, description, price, category, image, sort) values ('la-sazon-de-casa', 'Morocho', 'Bebida caliente de maíz con leche y canela.', 1.25, 'Bebidas', '', 50);
insert into public.dishes (business_id, name, description, price, category, image, sort) values ('la-sazon-de-casa', 'Jugo Natural', 'Mora, naranjilla o maracuyá.', 1.5, 'Bebidas', '', 60);
