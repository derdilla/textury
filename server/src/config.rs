#![allow(unused)]

use clap::Parser;
use serde::Deserialize;
use std::path::PathBuf;
use tracing::error;

/// Configurations that can't be changed after starting the server.
#[derive(Debug)]
pub struct Config {
    pub socket: String,
    pub db_path: String,
    pub idm_provides: Vec<IdentityProvider>,
    pub backup_path: Option<String>,
    pub admin_socket: Option<String>,
    // TODO: compiler file paths
}

#[derive(Debug, Deserialize)]
pub struct IdentityProvider {
    pub name: String,
    pub client_id: String,
    pub issuer: String,
}

impl Config {
    pub fn resolve() -> Option<Config> {
        let cli = CLI::parse();
        let raw = match std::fs::read_to_string(&cli.config_path) {
            Ok(raw) => raw,
            Err(e) => {
                error!(
                    "Unable to read config file at {}",
                    cli.config_path
                );
                return None;
            }
        };
        let file: ConfigFile = match toml::from_str(&raw) {
            Ok(config) => config,
            Err(e) => {
                error!("Failed to parse config file: {}", e);
                return None;
            }
        };

        Some(Config {
            socket: cli.socket.or(file.socket).expect("missing socket"),
            db_path: cli
                .db_path
                .or(file.database)
                .expect("missing database config"),
            idm_provides: file.idp.unwrap_or(Vec::new()),
            backup_path: cli.backup_path
                .or(file.backup_path),
            admin_socket: cli.admin_socket
                .or(file.admin_socket),
        })
    }
}

/// Start the textury server. ENV overrides CLI overrides config-file.
#[derive(Parser, Debug)]
#[command(version, about, long_about = None)]
struct CLI {
    /// Path of the config file. Environment variables and CLI arguments take precedence for duplicate attributes.
    #[arg(short, long, env = "TEXTURY_CONFIG_PATH", default_value_t = "textury.toml".to_string())]
    config_path: String,
    /// Where to open the web-server
    #[arg(short, long, env = "TEXTURY_SOCKET")]
    socket: Option<String>,
    #[arg(short, long, env = "TEXTURY_DB_PATH")]
    db_path: Option<String>,
    #[arg(short, long, env = "TEXTURY_BACKUP_PATH")]
    backup_path: Option<String>,
    #[arg(short, long, env = "TEXTURY_ADMIN_SOCKET_PATH")]
    admin_socket: Option<String>,
}

#[derive(Deserialize)]
struct ConfigFile {
    socket: Option<String>,
    database: Option<String>,
    idp: Option<Vec<IdentityProvider>>,
    backup_path: Option<String>,
    admin_socket: Option<String>
}
