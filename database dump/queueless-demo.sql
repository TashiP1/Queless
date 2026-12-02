-- Adapted from the assessment pg_dump for the QueueLess schema.
CREATE SCHEMA queueless;

--
-- PostgreSQL database dump
--


-- Dumped from database version 19.0
-- Dumped by pg_dump version 19.0

SET statement_timeout = 0;
SET lock_timeout = 0;
SET idle_in_transaction_session_timeout = 0;
SET client_encoding = 'UTF8';
SET standard_conforming_strings = on;
SELECT pg_catalog.set_config('search_path', '', false);
SET check_function_bodies = false;
SET xmloption = content;
SET client_min_messages = warning;
SET row_security = off;

SET default_tablespace = '';

SET default_table_access_method = heap;

--
-- Name: api_keys; Type: TABLE; Schema: queueless; Owner: -
--

CREATE TABLE queueless.api_keys (
    id text NOT NULL,
    restaurant_id text NOT NULL,
    name text NOT NULL,
    digest text NOT NULL,
    created_at text NOT NULL,
    expires_at text NOT NULL,
    revoked_at text
);


--
-- Name: menu_items; Type: TABLE; Schema: queueless; Owner: -
--

CREATE TABLE queueless.menu_items (
    restaurant_id text NOT NULL,
    id text NOT NULL,
    name text NOT NULL,
    description text NOT NULL,
    category text NOT NULL,
    image text NOT NULL,
    price double precision NOT NULL,
    available boolean NOT NULL,
    CONSTRAINT menu_items_price_check CHECK ((price >= (0)::double precision))
);


--
-- Name: order_items; Type: TABLE; Schema: queueless; Owner: -
--

CREATE TABLE queueless.order_items (
    order_id text NOT NULL,
    item_id text NOT NULL,
    name text NOT NULL,
    price double precision NOT NULL,
    quantity integer NOT NULL,
    image text NOT NULL,
    line integer NOT NULL,
    CONSTRAINT order_items_quantity_check CHECK ((quantity > 0))
);


--
-- Name: pre_orders; Type: TABLE; Schema: queueless; Owner: -
--

CREATE TABLE queueless.pre_orders (
    id text NOT NULL,
    request_id text,
    customer_id text,
    restaurant_id text NOT NULL,
    queue_entry_id text,
    total double precision NOT NULL,
    collection_time text NOT NULL,
    status text NOT NULL,
    created_at text NOT NULL,
    updated_at text NOT NULL,
    CONSTRAINT pre_orders_status_check CHECK ((status = ANY (ARRAY['Pending'::text, 'Preparing'::text, 'Ready'::text, 'Completed'::text])))
);


--
-- Name: qr_receipts; Type: TABLE; Schema: queueless; Owner: -
--

CREATE TABLE queueless.qr_receipts (
    id text NOT NULL,
    customer_id text NOT NULL,
    restaurant_id text NOT NULL,
    expires_at text NOT NULL
);


--
-- Name: queue_entries; Type: TABLE; Schema: queueless; Owner: -
--

CREATE TABLE queueless.queue_entries (
    id text NOT NULL,
    restaurant_id text NOT NULL,
    customer_id text,
    request_id text,
    name text NOT NULL,
    party_size integer NOT NULL,
    status text NOT NULL,
    joined_at text NOT NULL,
    completed_at text,
    rank integer,
    sample boolean DEFAULT false NOT NULL,
    CONSTRAINT queue_entries_status_check CHECK ((status = ANY (ARRAY['Waiting'::text, 'Served'::text, 'Absent'::text])))
);


--
-- Name: restaurants; Type: TABLE; Schema: queueless; Owner: -
--

CREATE TABLE queueless.restaurants (
    id text NOT NULL,
    name text NOT NULL,
    tagline text NOT NULL,
    cuisine text NOT NULL,
    city text NOT NULL,
    distance text NOT NULL,
    image text NOT NULL,
    opens_at text NOT NULL,
    closes_at text NOT NULL,
    timezone text NOT NULL,
    capacity integer NOT NULL,
    default_service_minutes double precision NOT NULL,
    accepting boolean NOT NULL,
    qr_digest text NOT NULL,
    qr_expires text NOT NULL,
    CONSTRAINT restaurants_capacity_check CHECK ((capacity >= 0))
);


--
-- Name: service_records; Type: TABLE; Schema: queueless; Owner: -
--

CREATE TABLE queueless.service_records (
    id text NOT NULL,
    restaurant_id text NOT NULL,
    entry_id text,
    staff_id text,
    minutes double precision NOT NULL,
    completed_at text
);


--
-- Name: sessions; Type: TABLE; Schema: queueless; Owner: -
--

CREATE TABLE queueless.sessions (
    token text NOT NULL,
    user_id text NOT NULL,
    expires_at text NOT NULL
);


--
-- Name: users; Type: TABLE; Schema: queueless; Owner: -
--

CREATE TABLE queueless.users (
    id text NOT NULL,
    email text NOT NULL,
    name text NOT NULL,
    role text NOT NULL,
    password_hash text NOT NULL,
    restaurant_id text,
    active boolean DEFAULT true NOT NULL,
    CONSTRAINT users_role_check CHECK ((role = ANY (ARRAY['customer'::text, 'staff'::text, 'kitchen'::text, 'manager'::text, 'admin'::text])))
);


--
-- Data for Name: api_keys; Type: TABLE DATA; Schema: queueless; Owner: -
--



--
-- Data for Name: menu_items; Type: TABLE DATA; Schema: queueless; Owner: -
--

INSERT INTO queueless.menu_items VALUES ('garden-bistro', 'chicken-burger', 'Chicken Burger', 'Crispy chicken, fresh lettuce and our signature sauce.', 'Burgers', 'burger', 12, true);
INSERT INTO queueless.menu_items VALUES ('garden-bistro', 'french-fries', 'French Fries', 'Golden, crispy fries with a pinch of sea salt.', 'Sides', 'fries', 5, true);
INSERT INTO queueless.menu_items VALUES ('garden-bistro', 'iced-latte', 'Iced Latte', 'Fresh espresso poured over ice and silky milk.', 'Beverages', 'latte', 8, true);
INSERT INTO queueless.menu_items VALUES ('mountain-cafe', 'chicken-burger', 'Chicken Burger', 'Crispy chicken, fresh lettuce and our signature sauce.', 'Burgers', 'burger', 12, true);
INSERT INTO queueless.menu_items VALUES ('mountain-cafe', 'french-fries', 'French Fries', 'Golden, crispy fries with a pinch of sea salt.', 'Sides', 'fries', 5, true);
INSERT INTO queueless.menu_items VALUES ('mountain-cafe', 'iced-latte', 'Iced Latte', 'Fresh espresso poured over ice and silky milk.', 'Beverages', 'latte', 8, true);


--
-- Data for Name: order_items; Type: TABLE DATA; Schema: queueless; Owner: -
--



--
-- Data for Name: pre_orders; Type: TABLE DATA; Schema: queueless; Owner: -
--



--
-- Data for Name: qr_receipts; Type: TABLE DATA; Schema: queueless; Owner: -
--



--
-- Data for Name: queue_entries; Type: TABLE DATA; Schema: queueless; Owner: -
--

INSERT INTO queueless.queue_entries VALUES ('51becace-9116-4f10-868e-21087839fcfd', 'garden-bistro', 'sample-0', NULL, 'Karma', 2, 'Waiting', '2026-12-01T15:15:10.330Z', NULL, NULL, true);
INSERT INTO queueless.queue_entries VALUES ('9e004b61-d933-42ab-bb1e-6331c9defc3b', 'garden-bistro', 'sample-1', NULL, 'Sonam', 2, 'Waiting', '2026-12-01T15:16:10.330Z', NULL, NULL, true);
INSERT INTO queueless.queue_entries VALUES ('7aa299c7-d294-44fd-b194-8a064ce6b5b6', 'garden-bistro', 'sample-2', NULL, 'Dechen', 2, 'Waiting', '2026-12-01T15:17:10.330Z', NULL, NULL, true);
INSERT INTO queueless.queue_entries VALUES ('ad5545a4-bd0b-4f5b-bf9c-2b0a3af5cb28', 'garden-bistro', 'sample-3', NULL, 'Jigme', 2, 'Waiting', '2026-12-01T15:18:10.330Z', NULL, NULL, true);


--
-- Data for Name: restaurants; Type: TABLE DATA; Schema: queueless; Owner: -
--

INSERT INTO queueless.restaurants VALUES ('garden-bistro', 'The Garden Bistro', 'Pre-order and skip the queue', 'Casual Dining', 'Thimphu', '0.3 km', 'restaurant', '08:00', '22:00', 'Asia/Thimphu', 2, 6, true, 'a8229921d3509af703614c48534e19745e9ad37d4676573d5661837f4f52e95d', '2027-12-31T23:59:59Z');
INSERT INTO queueless.restaurants VALUES ('mountain-cafe', 'Mountain Café', 'Your daily dose of something good', 'Café & Bakery', 'Thimphu', '0.8 km', 'restaurant', '07:00', '21:00', 'Asia/Thimphu', 1, 4, true, '66a7fccccafd445852f610db05fa3b543fc73db89acb91c6ae7cf4d32a812ca3', '2027-12-31T23:59:59Z');


--
-- Data for Name: service_records; Type: TABLE DATA; Schema: queueless; Owner: -
--



--
-- Data for Name: sessions; Type: TABLE DATA; Schema: queueless; Owner: -
--



--
-- Data for Name: users; Type: TABLE DATA; Schema: queueless; Owner: -
--

INSERT INTO queueless.users VALUES ('0210436c-fe7b-4a30-a11f-a36588f18c05', 'customer@queueless.demo', 'Tashi', 'customer', '79ab718c57c4bd347babfc49869c4657:ffeea57b0504718b8b0eb8d4dd5202aaffdcef4de2230a60023dcfca62954747d891bf5726769c7da843d0ab40d946f9d0787028be6a6bd43a7f6610eaaf9cec', NULL, true);
INSERT INTO queueless.users VALUES ('b3d0703f-2f0e-4358-b105-6e1a8f622ab2', 'staff@queueless.demo', 'Pema • Front of house', 'staff', 'e5f4d1ec54e9df04e3b936bdd1f03743:0e1488ada53cf7b2d411bbf792ee83c634920ca37e7dd6a56142a80b56d9101d153dfd6442324136bb2f1d355f4c3db93d0d2267f2f068814c7976b483cbcdbd', 'garden-bistro', true);
INSERT INTO queueless.users VALUES ('6637e2bf-f5b4-4ff6-965a-9879ef1633ef', 'kitchen@queueless.demo', 'Mei • Kitchen', 'kitchen', '6976de128f714b1dc67ca372732fc02e:98726df4ee9ccd8f1ed57ea27c6342885b078530fe8a5555336570dfafa5cf10bd4ff98881ab969185a3c46069ddb18130df72fe443e736fe626d3ab9340caaa', 'garden-bistro', true);
INSERT INTO queueless.users VALUES ('5984a5c3-802e-4612-b275-97da13264c62', 'manager@queueless.demo', 'Tashi • Manager', 'manager', '0cc2cf88f14c59a36fa5e3ecd12458c1:93a1c9c68ec05996093ab86cce1f978fccbe874dd0195d7c1a99038c7e69398e5a89be486b622feaff289f99f5112962d60257ce4ece0c07eddbc3e1d4586301', 'garden-bistro', true);


--
-- Name: api_keys api_keys_digest_key; Type: CONSTRAINT; Schema: queueless; Owner: -
--

ALTER TABLE ONLY queueless.api_keys
    ADD CONSTRAINT api_keys_digest_key UNIQUE (digest);


--
-- Name: api_keys api_keys_pkey; Type: CONSTRAINT; Schema: queueless; Owner: -
--

ALTER TABLE ONLY queueless.api_keys
    ADD CONSTRAINT api_keys_pkey PRIMARY KEY (id);


--
-- Name: menu_items menu_items_pkey; Type: CONSTRAINT; Schema: queueless; Owner: -
--

ALTER TABLE ONLY queueless.menu_items
    ADD CONSTRAINT menu_items_pkey PRIMARY KEY (restaurant_id, id);


--
-- Name: order_items order_items_pkey; Type: CONSTRAINT; Schema: queueless; Owner: -
--

ALTER TABLE ONLY queueless.order_items
    ADD CONSTRAINT order_items_pkey PRIMARY KEY (order_id, item_id);


--
-- Name: pre_orders pre_orders_pkey; Type: CONSTRAINT; Schema: queueless; Owner: -
--

ALTER TABLE ONLY queueless.pre_orders
    ADD CONSTRAINT pre_orders_pkey PRIMARY KEY (id);


--
-- Name: qr_receipts qr_receipts_pkey; Type: CONSTRAINT; Schema: queueless; Owner: -
--

ALTER TABLE ONLY queueless.qr_receipts
    ADD CONSTRAINT qr_receipts_pkey PRIMARY KEY (id);


--
-- Name: queue_entries queue_entries_pkey; Type: CONSTRAINT; Schema: queueless; Owner: -
--

ALTER TABLE ONLY queueless.queue_entries
    ADD CONSTRAINT queue_entries_pkey PRIMARY KEY (id);


--
-- Name: restaurants restaurants_pkey; Type: CONSTRAINT; Schema: queueless; Owner: -
--

ALTER TABLE ONLY queueless.restaurants
    ADD CONSTRAINT restaurants_pkey PRIMARY KEY (id);


--
-- Name: service_records service_records_entry_id_key; Type: CONSTRAINT; Schema: queueless; Owner: -
--

ALTER TABLE ONLY queueless.service_records
    ADD CONSTRAINT service_records_entry_id_key UNIQUE (entry_id);


--
-- Name: service_records service_records_pkey; Type: CONSTRAINT; Schema: queueless; Owner: -
--

ALTER TABLE ONLY queueless.service_records
    ADD CONSTRAINT service_records_pkey PRIMARY KEY (id);


--
-- Name: sessions sessions_pkey; Type: CONSTRAINT; Schema: queueless; Owner: -
--

ALTER TABLE ONLY queueless.sessions
    ADD CONSTRAINT sessions_pkey PRIMARY KEY (token);


--
-- Name: users users_email_key; Type: CONSTRAINT; Schema: queueless; Owner: -
--

ALTER TABLE ONLY queueless.users
    ADD CONSTRAINT users_email_key UNIQUE (email);


--
-- Name: users users_pkey; Type: CONSTRAINT; Schema: queueless; Owner: -
--

ALTER TABLE ONLY queueless.users
    ADD CONSTRAINT users_pkey PRIMARY KEY (id);


--
-- Name: one_active_entry; Type: INDEX; Schema: queueless; Owner: -
--

CREATE UNIQUE INDEX one_active_entry ON queueless.queue_entries USING btree (restaurant_id, customer_id) WHERE (status = 'Waiting'::text);


--
-- Name: order_request; Type: INDEX; Schema: queueless; Owner: -
--

CREATE UNIQUE INDEX order_request ON queueless.pre_orders USING btree (customer_id, request_id);


--
-- Name: queue_request; Type: INDEX; Schema: queueless; Owner: -
--

CREATE UNIQUE INDEX queue_request ON queueless.queue_entries USING btree (restaurant_id, customer_id, request_id);


--
-- Name: api_keys api_keys_restaurant_id_fkey; Type: FK CONSTRAINT; Schema: queueless; Owner: -
--

ALTER TABLE ONLY queueless.api_keys
    ADD CONSTRAINT api_keys_restaurant_id_fkey FOREIGN KEY (restaurant_id) REFERENCES queueless.restaurants(id);


--
-- Name: menu_items menu_items_restaurant_id_fkey; Type: FK CONSTRAINT; Schema: queueless; Owner: -
--

ALTER TABLE ONLY queueless.menu_items
    ADD CONSTRAINT menu_items_restaurant_id_fkey FOREIGN KEY (restaurant_id) REFERENCES queueless.restaurants(id);


--
-- Name: order_items order_items_order_id_fkey; Type: FK CONSTRAINT; Schema: queueless; Owner: -
--

ALTER TABLE ONLY queueless.order_items
    ADD CONSTRAINT order_items_order_id_fkey FOREIGN KEY (order_id) REFERENCES queueless.pre_orders(id);


--
-- Name: pre_orders pre_orders_queue_entry_id_fkey; Type: FK CONSTRAINT; Schema: queueless; Owner: -
--

ALTER TABLE ONLY queueless.pre_orders
    ADD CONSTRAINT pre_orders_queue_entry_id_fkey FOREIGN KEY (queue_entry_id) REFERENCES queueless.queue_entries(id);


--
-- Name: pre_orders pre_orders_restaurant_id_fkey; Type: FK CONSTRAINT; Schema: queueless; Owner: -
--

ALTER TABLE ONLY queueless.pre_orders
    ADD CONSTRAINT pre_orders_restaurant_id_fkey FOREIGN KEY (restaurant_id) REFERENCES queueless.restaurants(id);


--
-- Name: qr_receipts qr_receipts_customer_id_fkey; Type: FK CONSTRAINT; Schema: queueless; Owner: -
--

ALTER TABLE ONLY queueless.qr_receipts
    ADD CONSTRAINT qr_receipts_customer_id_fkey FOREIGN KEY (customer_id) REFERENCES queueless.users(id);


--
-- Name: qr_receipts qr_receipts_restaurant_id_fkey; Type: FK CONSTRAINT; Schema: queueless; Owner: -
--

ALTER TABLE ONLY queueless.qr_receipts
    ADD CONSTRAINT qr_receipts_restaurant_id_fkey FOREIGN KEY (restaurant_id) REFERENCES queueless.restaurants(id);


--
-- Name: queue_entries queue_entries_restaurant_id_fkey; Type: FK CONSTRAINT; Schema: queueless; Owner: -
--

ALTER TABLE ONLY queueless.queue_entries
    ADD CONSTRAINT queue_entries_restaurant_id_fkey FOREIGN KEY (restaurant_id) REFERENCES queueless.restaurants(id);


--
-- Name: service_records service_records_entry_id_fkey; Type: FK CONSTRAINT; Schema: queueless; Owner: -
--

ALTER TABLE ONLY queueless.service_records
    ADD CONSTRAINT service_records_entry_id_fkey FOREIGN KEY (entry_id) REFERENCES queueless.queue_entries(id);


--
-- Name: service_records service_records_restaurant_id_fkey; Type: FK CONSTRAINT; Schema: queueless; Owner: -
--

ALTER TABLE ONLY queueless.service_records
    ADD CONSTRAINT service_records_restaurant_id_fkey FOREIGN KEY (restaurant_id) REFERENCES queueless.restaurants(id);


--
-- Name: service_records service_records_staff_id_fkey; Type: FK CONSTRAINT; Schema: queueless; Owner: -
--

ALTER TABLE ONLY queueless.service_records
    ADD CONSTRAINT service_records_staff_id_fkey FOREIGN KEY (staff_id) REFERENCES queueless.users(id);


--
-- Name: sessions sessions_user_id_fkey; Type: FK CONSTRAINT; Schema: queueless; Owner: -
--

ALTER TABLE ONLY queueless.sessions
    ADD CONSTRAINT sessions_user_id_fkey FOREIGN KEY (user_id) REFERENCES queueless.users(id);


--
-- Name: users users_restaurant_id_fkey; Type: FK CONSTRAINT; Schema: queueless; Owner: -
--

ALTER TABLE ONLY queueless.users
    ADD CONSTRAINT users_restaurant_id_fkey FOREIGN KEY (restaurant_id) REFERENCES queueless.restaurants(id);


--
-- Name: api_keys; Type: ROW SECURITY; Schema: queueless; Owner: -
--

ALTER TABLE queueless.api_keys ENABLE ROW LEVEL SECURITY;

--
-- Name: menu_items; Type: ROW SECURITY; Schema: queueless; Owner: -
--

ALTER TABLE queueless.menu_items ENABLE ROW LEVEL SECURITY;

--
-- Name: order_items; Type: ROW SECURITY; Schema: queueless; Owner: -
--

ALTER TABLE queueless.order_items ENABLE ROW LEVEL SECURITY;

--
-- Name: pre_orders; Type: ROW SECURITY; Schema: queueless; Owner: -
--

ALTER TABLE queueless.pre_orders ENABLE ROW LEVEL SECURITY;

--
-- Name: qr_receipts; Type: ROW SECURITY; Schema: queueless; Owner: -
--

ALTER TABLE queueless.qr_receipts ENABLE ROW LEVEL SECURITY;

--
-- Name: queue_entries; Type: ROW SECURITY; Schema: queueless; Owner: -
--

ALTER TABLE queueless.queue_entries ENABLE ROW LEVEL SECURITY;

--
-- Name: restaurants; Type: ROW SECURITY; Schema: queueless; Owner: -
--

ALTER TABLE queueless.restaurants ENABLE ROW LEVEL SECURITY;

--
-- Name: service_records; Type: ROW SECURITY; Schema: queueless; Owner: -
--

ALTER TABLE queueless.service_records ENABLE ROW LEVEL SECURITY;

--
-- Name: sessions; Type: ROW SECURITY; Schema: queueless; Owner: -
--

ALTER TABLE queueless.sessions ENABLE ROW LEVEL SECURITY;

--
-- Name: users; Type: ROW SECURITY; Schema: queueless; Owner: -
--

ALTER TABLE queueless.users ENABLE ROW LEVEL SECURITY;

--
-- PostgreSQL database dump complete
--



INSERT INTO queueless.users (id, email, name, role, password_hash)
VALUES ('assessment-admin', 'admin@queueless.demo', 'QueueLess Assessment Administrator', 'admin', '250208933a265e65625a29c68428ef86:f08752b73cab8f264dbed7581dc6221b181ff95a8d9aed728e2de9810add7e7b5aaf45f93d3b7553daec7628e7ed29eba01923e298b906e32999f2fcbf6de7c6');
