-- MariaDB dump 10.19  Distrib 10.4.32-MariaDB, for Win64 (AMD64)
--
-- Host: localhost    Database: streamflix
-- ------------------------------------------------------
-- Server version	10.4.32-MariaDB

/*!40101 SET @OLD_CHARACTER_SET_CLIENT=@@CHARACTER_SET_CLIENT */;
/*!40101 SET @OLD_CHARACTER_SET_RESULTS=@@CHARACTER_SET_RESULTS */;
/*!40101 SET @OLD_COLLATION_CONNECTION=@@COLLATION_CONNECTION */;
/*!40101 SET NAMES utf8mb4 */;
/*!40103 SET @OLD_TIME_ZONE=@@TIME_ZONE */;
/*!40103 SET TIME_ZONE='+00:00' */;
/*!40014 SET @OLD_UNIQUE_CHECKS=@@UNIQUE_CHECKS, UNIQUE_CHECKS=0 */;
/*!40014 SET @OLD_FOREIGN_KEY_CHECKS=@@FOREIGN_KEY_CHECKS, FOREIGN_KEY_CHECKS=0 */;
/*!40101 SET @OLD_SQL_MODE=@@SQL_MODE, SQL_MODE='NO_AUTO_VALUE_ON_ZERO' */;
/*!40111 SET @OLD_SQL_NOTES=@@SQL_NOTES, SQL_NOTES=0 */;

--
-- Current Database: `streamflix`
--

CREATE DATABASE /*!32312 IF NOT EXISTS*/ `streamflix` /*!40100 DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci */;

USE `streamflix`;

--
-- Table structure for table `episodios`
--

DROP TABLE IF EXISTS `episodios`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `episodios` (
  `id` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  `temporada_id` bigint(20) unsigned NOT NULL,
  `numero_episodio` int(11) NOT NULL,
  `titulo` varchar(200) NOT NULL,
  `descripcion` text DEFAULT NULL,
  `duracion_minutos` int(11) DEFAULT NULL CHECK (`duracion_minutos` > 0),
  `fecha_lanzamiento` date DEFAULT NULL,
  `video_url` varchar(500) DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `temporada_id` (`temporada_id`,`numero_episodio`),
  KEY `idx_episodios_temporada` (`temporada_id`),
  CONSTRAINT `fk_episodio_temporada` FOREIGN KEY (`temporada_id`) REFERENCES `temporadas` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB AUTO_INCREMENT=6 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `episodios`
--

LOCK TABLES `episodios` WRITE;
/*!40000 ALTER TABLE `episodios` DISABLE KEYS */;
INSERT INTO `episodios` VALUES (1,1,1,'La desaparicion de Will Byers',NULL,48,NULL,NULL),(2,1,2,'La loca de Maple Street',NULL,55,NULL,NULL),(3,2,1,'MADMAX',NULL,56,NULL,NULL),(4,3,1,'Miércoles nace para ser diferente',NULL,58,NULL,NULL),(5,4,1,'Secretos',NULL,57,NULL,NULL);
/*!40000 ALTER TABLE `episodios` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `favoritos`
--

DROP TABLE IF EXISTS `favoritos`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `favoritos` (
  `id` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  `perfil_id` bigint(20) unsigned NOT NULL,
  `pelicula_id` bigint(20) unsigned DEFAULT NULL,
  `serie_id` bigint(20) unsigned DEFAULT NULL,
  `fecha_agregado` timestamp NOT NULL DEFAULT current_timestamp(),
  PRIMARY KEY (`id`),
  KEY `fk_favorito_pelicula` (`pelicula_id`),
  KEY `fk_favorito_serie` (`serie_id`),
  KEY `idx_favoritos_perfil` (`perfil_id`),
  CONSTRAINT `fk_favorito_pelicula` FOREIGN KEY (`pelicula_id`) REFERENCES `peliculas` (`id`),
  CONSTRAINT `fk_favorito_perfil` FOREIGN KEY (`perfil_id`) REFERENCES `perfiles` (`id`) ON DELETE CASCADE,
  CONSTRAINT `fk_favorito_serie` FOREIGN KEY (`serie_id`) REFERENCES `series` (`id`),
  CONSTRAINT `chk_favorito_contenido` CHECK (`pelicula_id` is not null or `serie_id` is not null)
) ENGINE=InnoDB AUTO_INCREMENT=4 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `favoritos`
--

LOCK TABLES `favoritos` WRITE;
/*!40000 ALTER TABLE `favoritos` DISABLE KEYS */;
INSERT INTO `favoritos` VALUES (1,1,1,NULL,'2026-12-03 23:22:17'),(2,1,2,NULL,'2026-12-03 23:22:17'),(3,3,3,NULL,'2026-12-03 23:22:17');
/*!40000 ALTER TABLE `favoritos` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `generos`
--

DROP TABLE IF EXISTS `generos`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `generos` (
  `id` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  `nombre` varchar(50) NOT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `nombre` (`nombre`)
) ENGINE=InnoDB AUTO_INCREMENT=9 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `generos`
--

LOCK TABLES `generos` WRITE;
/*!40000 ALTER TABLE `generos` DISABLE KEYS */;
INSERT INTO `generos` VALUES (1,'Accion'),(2,'Aventura'),(5,'Ciencia Ficcion'),(4,'Comedia'),(3,'Drama'),(6,'Fantasia'),(7,'Superheroes'),(8,'Terror');
/*!40000 ALTER TABLE `generos` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `pelicula_genero`
--

DROP TABLE IF EXISTS `pelicula_genero`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `pelicula_genero` (
  `pelicula_id` bigint(20) unsigned NOT NULL,
  `genero_id` bigint(20) unsigned NOT NULL,
  PRIMARY KEY (`pelicula_id`,`genero_id`),
  KEY `fk_pg_genero` (`genero_id`),
  CONSTRAINT `fk_pg_genero` FOREIGN KEY (`genero_id`) REFERENCES `generos` (`id`),
  CONSTRAINT `fk_pg_pelicula` FOREIGN KEY (`pelicula_id`) REFERENCES `peliculas` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `pelicula_genero`
--

LOCK TABLES `pelicula_genero` WRITE;
/*!40000 ALTER TABLE `pelicula_genero` DISABLE KEYS */;
/*!40000 ALTER TABLE `pelicula_genero` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `peliculas`
--

DROP TABLE IF EXISTS `peliculas`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `peliculas` (
  `id` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  `titulo` varchar(200) NOT NULL,
  `descripcion` text DEFAULT NULL,
  `anio` int(11) DEFAULT NULL CHECK (`anio` > 1900),
  `duracion_minutos` int(11) DEFAULT NULL CHECK (`duracion_minutos` > 0),
  `clasificacion` varchar(20) DEFAULT NULL,
  `calificacion` decimal(3,1) DEFAULT NULL CHECK (`calificacion` >= 0 and `calificacion` <= 5),
  `portada_url` varchar(500) DEFAULT NULL,
  `fecha_creacion` timestamp NOT NULL DEFAULT current_timestamp(),
  PRIMARY KEY (`id`),
  KEY `idx_peliculas_titulo` (`titulo`)
) ENGINE=InnoDB AUTO_INCREMENT=4 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `peliculas`
--

LOCK TABLES `peliculas` WRITE;
/*!40000 ALTER TABLE `peliculas` DISABLE KEYS */;
INSERT INTO `peliculas` VALUES (1,'Interstellar','Viaje espacial para salvar la humanidad',2014,169,'PG13',5.0,NULL,'2026-12-03 23:22:17'),(2,'Avengers Endgame','Batalla final contra Thanos',2019,181,'PG13',4.9,NULL,'2026-12-03 23:22:17'),(3,'Dune Parte 2','Guerra por Arrakis',2024,166,'PG13',4.8,NULL,'2026-12-03 23:22:17');
/*!40000 ALTER TABLE `peliculas` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `perfiles`
--

DROP TABLE IF EXISTS `perfiles`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `perfiles` (
  `id` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  `usuario_id` bigint(20) unsigned NOT NULL,
  `nombre` varchar(100) NOT NULL,
  `tipo` varchar(20) NOT NULL,
  `idioma` varchar(20) DEFAULT 'ES',
  `fecha_creacion` timestamp NOT NULL DEFAULT current_timestamp(),
  PRIMARY KEY (`id`),
  KEY `fk_perfil_usuario` (`usuario_id`),
  CONSTRAINT `fk_perfil_usuario` FOREIGN KEY (`usuario_id`) REFERENCES `usuarios` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB AUTO_INCREMENT=4 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `perfiles`
--

LOCK TABLES `perfiles` WRITE;
/*!40000 ALTER TABLE `perfiles` DISABLE KEYS */;
INSERT INTO `perfiles` VALUES (1,1,'Juan','ADULTO','ES','2026-12-03 23:22:16'),(2,1,'Kids','INFANTIL','ES','2026-12-03 23:22:16'),(3,2,'Maria','ADULTO','ES','2026-12-03 23:22:16');
/*!40000 ALTER TABLE `perfiles` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `planes`
--

DROP TABLE IF EXISTS `planes`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `planes` (
  `id` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  `nombre` varchar(30) NOT NULL,
  `precio` decimal(8,2) NOT NULL CHECK (`precio` >= 0),
  `calidad` varchar(20) NOT NULL,
  `dispositivos_max` int(11) NOT NULL CHECK (`dispositivos_max` > 0),
  `activo` tinyint(1) DEFAULT 1,
  `fecha_creacion` timestamp NOT NULL DEFAULT current_timestamp(),
  PRIMARY KEY (`id`),
  UNIQUE KEY `nombre` (`nombre`)
) ENGINE=InnoDB AUTO_INCREMENT=4 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `planes`
--

LOCK TABLES `planes` WRITE;
/*!40000 ALTER TABLE `planes` DISABLE KEYS */;
INSERT INTO `planes` VALUES (1,'Basico',7.99,'HD',1,1,'2026-12-03 23:22:16'),(2,'Estandar',12.99,'FULL_HD',2,1,'2026-12-03 23:22:16'),(3,'Premium',17.99,'4K',4,1,'2026-12-03 23:22:16');
/*!40000 ALTER TABLE `planes` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `serie_genero`
--

DROP TABLE IF EXISTS `serie_genero`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `serie_genero` (
  `serie_id` bigint(20) unsigned NOT NULL,
  `genero_id` bigint(20) unsigned NOT NULL,
  PRIMARY KEY (`serie_id`,`genero_id`),
  KEY `fk_sg_genero` (`genero_id`),
  CONSTRAINT `fk_sg_genero` FOREIGN KEY (`genero_id`) REFERENCES `generos` (`id`),
  CONSTRAINT `fk_sg_serie` FOREIGN KEY (`serie_id`) REFERENCES `series` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `serie_genero`
--

LOCK TABLES `serie_genero` WRITE;
/*!40000 ALTER TABLE `serie_genero` DISABLE KEYS */;
/*!40000 ALTER TABLE `serie_genero` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `series`
--

DROP TABLE IF EXISTS `series`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `series` (
  `id` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  `titulo` varchar(200) NOT NULL,
  `descripcion` text DEFAULT NULL,
  `anio_lanzamiento` int(11) DEFAULT NULL,
  `clasificacion` varchar(20) DEFAULT NULL,
  `calificacion` decimal(3,1) DEFAULT NULL CHECK (`calificacion` >= 0 and `calificacion` <= 5),
  `estado` varchar(20) DEFAULT NULL CHECK (`estado` in ('EN_EMISION','FINALIZADA')),
  `portada_url` varchar(500) DEFAULT NULL,
  `fecha_creacion` timestamp NOT NULL DEFAULT current_timestamp(),
  PRIMARY KEY (`id`),
  KEY `idx_series_titulo` (`titulo`)
) ENGINE=InnoDB AUTO_INCREMENT=4 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `series`
--

LOCK TABLES `series` WRITE;
/*!40000 ALTER TABLE `series` DISABLE KEYS */;
INSERT INTO `series` VALUES (1,'Stranger Things','Misterio y ciencia ficcion',2016,'TV14',4.9,'EN_EMISION',NULL,'2026-12-03 23:22:17'),(2,'Wednesday','Merlina Addams',2022,'TV14',4.7,'EN_EMISION',NULL,'2026-12-03 23:22:17'),(3,'Dark','Viajes en el tiempo',2017,'TVMA',4.9,'FINALIZADA',NULL,'2026-12-03 23:22:17');
/*!40000 ALTER TABLE `series` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `temporadas`
--

DROP TABLE IF EXISTS `temporadas`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `temporadas` (
  `id` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  `serie_id` bigint(20) unsigned NOT NULL,
  `numero_temporada` int(11) NOT NULL,
  `titulo` varchar(200) DEFAULT NULL,
  `fecha_estreno` date DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `serie_id` (`serie_id`,`numero_temporada`),
  KEY `idx_temporadas_serie` (`serie_id`),
  CONSTRAINT `fk_temporada_serie` FOREIGN KEY (`serie_id`) REFERENCES `series` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB AUTO_INCREMENT=5 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `temporadas`
--

LOCK TABLES `temporadas` WRITE;
/*!40000 ALTER TABLE `temporadas` DISABLE KEYS */;
INSERT INTO `temporadas` VALUES (1,1,1,'Temporada 1',NULL),(2,1,2,'Temporada 2',NULL),(3,2,1,'Temporada 1',NULL),(4,3,1,'Temporada 1',NULL);
/*!40000 ALTER TABLE `temporadas` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `usuarios`
--

DROP TABLE IF EXISTS `usuarios`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `usuarios` (
  `id` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  `plan_id` bigint(20) unsigned NOT NULL,
  `nombre` varchar(100) NOT NULL,
  `email` varchar(150) NOT NULL,
  `pais` varchar(50) NOT NULL,
  `fecha_registro` timestamp NOT NULL DEFAULT current_timestamp(),
  PRIMARY KEY (`id`),
  UNIQUE KEY `email` (`email`),
  KEY `fk_usuario_plan` (`plan_id`),
  CONSTRAINT `fk_usuario_plan` FOREIGN KEY (`plan_id`) REFERENCES `planes` (`id`)
) ENGINE=InnoDB AUTO_INCREMENT=3 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `usuarios`
--

LOCK TABLES `usuarios` WRITE;
/*!40000 ALTER TABLE `usuarios` DISABLE KEYS */;
INSERT INTO `usuarios` VALUES (1,3,'Juan Perez','juan@streamflix.com','Bolivia','2026-12-03 23:22:16'),(2,2,'Maria Rojas','maria@streamflix.com','Bolivia','2026-12-03 23:22:16');
/*!40000 ALTER TABLE `usuarios` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `visualizaciones`
--

DROP TABLE IF EXISTS `visualizaciones`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `visualizaciones` (
  `id` bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  `perfil_id` bigint(20) unsigned NOT NULL,
  `pelicula_id` bigint(20) unsigned DEFAULT NULL,
  `episodio_id` bigint(20) unsigned DEFAULT NULL,
  `porcentaje_visto` decimal(5,2) DEFAULT NULL CHECK (`porcentaje_visto` >= 0 and `porcentaje_visto` <= 100),
  `fecha_visualizacion` timestamp NOT NULL DEFAULT current_timestamp(),
  PRIMARY KEY (`id`),
  KEY `fk_visualizacion_pelicula` (`pelicula_id`),
  KEY `fk_visualizacion_episodio` (`episodio_id`),
  KEY `idx_visualizaciones_perfil` (`perfil_id`),
  CONSTRAINT `fk_visualizacion_episodio` FOREIGN KEY (`episodio_id`) REFERENCES `episodios` (`id`),
  CONSTRAINT `fk_visualizacion_pelicula` FOREIGN KEY (`pelicula_id`) REFERENCES `peliculas` (`id`),
  CONSTRAINT `fk_visualizacion_perfil` FOREIGN KEY (`perfil_id`) REFERENCES `perfiles` (`id`)
) ENGINE=InnoDB AUTO_INCREMENT=4 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `visualizaciones`
--

LOCK TABLES `visualizaciones` WRITE;
/*!40000 ALTER TABLE `visualizaciones` DISABLE KEYS */;
INSERT INTO `visualizaciones` VALUES (1,1,1,NULL,100.00,'2026-12-03 23:22:17'),(2,1,2,NULL,75.00,'2026-12-03 23:22:17'),(3,3,3,NULL,45.00,'2026-12-03 23:22:17');
/*!40000 ALTER TABLE `visualizaciones` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Dumping routines for database 'streamflix'
--
/*!40103 SET TIME_ZONE=@OLD_TIME_ZONE */;

/*!40101 SET SQL_MODE=@OLD_SQL_MODE */;
/*!40014 SET FOREIGN_KEY_CHECKS=@OLD_FOREIGN_KEY_CHECKS */;
/*!40014 SET UNIQUE_CHECKS=@OLD_UNIQUE_CHECKS */;
/*!40101 SET CHARACTER_SET_CLIENT=@OLD_CHARACTER_SET_CLIENT */;
/*!40101 SET CHARACTER_SET_RESULTS=@OLD_CHARACTER_SET_RESULTS */;
/*!40101 SET COLLATION_CONNECTION=@OLD_COLLATION_CONNECTION */;
/*!40111 SET SQL_NOTES=@OLD_SQL_NOTES */;

-- Dump completed on 2026-12-03 19:32:27
