const { DataTypes } = require('sequelize');
const sequelize = require('../config/database');

const Vehiculo = sequelize.define('Vehiculo', {
  id: {
    type: DataTypes.INTEGER,
    primaryKey: true,
    autoIncrement: true,
    allowNull: false
  },
  patente: {
    type: DataTypes.STRING(15),
    allowNull: false,
    unique: {
      name: 'unique_vehiculo_patente',
      msg: 'Ya existe un vehículo registrado con esta patente'
    },
    set(val) {
      if (typeof val === 'string') {
        this.setDataValue('patente', val.trim().toUpperCase());
      } else {
        this.setDataValue('patente', val);
      }
    },
    validate: {
      notNull: {
        msg: 'La patente es obligatoria'
      },
      notEmpty: {
        msg: 'La patente no puede estar vacía'
      },
      len: {
        args: [5, 10],
        msg: 'La patente debe tener entre 5 y 10 caracteres'
      }
    }
  },
  marca: {
    type: DataTypes.STRING(50),
    allowNull: false,
    validate: {
      notNull: {
        msg: 'La marca es obligatoria'
      },
      notEmpty: {
        msg: 'La marca no puede estar vacía'
      }
    }
  },
  modelo: {
    type: DataTypes.STRING(50),
    allowNull: false,
    validate: {
      notNull: {
        msg: 'El modelo es obligatorio'
      },
      notEmpty: {
        msg: 'El modelo no puede estar vacío'
      }
    }
  },
  anio: {
    type: DataTypes.INTEGER,
    allowNull: true,
    validate: {
      isInt: {
        msg: 'El año debe ser un número entero'
      },
      min: {
        args: [1900],
        msg: 'El año no puede ser menor a 1900'
      },
      max: {
        args: [new Date().getFullYear() + 1],
        msg: `El año no puede ser mayor a ${new Date().getFullYear() + 1}`
      }
    }
  },
  color: {
    type: DataTypes.STRING(30),
    allowNull: true
  },
  activo: {
    type: DataTypes.BOOLEAN,
    allowNull: false,
    defaultValue: true
  },
  cliente_id: {
    type: DataTypes.INTEGER,
    allowNull: false,
    references: {
      model: 'clientes',
      key: 'id'
    },
    validate: {
      notNull: {
        msg: 'El ID del cliente asociado es obligatorio'
      },
      isInt: {
        msg: 'El ID del cliente debe ser un número entero válido'
      }
    }
  }
}, {
  tableName: 'vehiculos',
  underscored: true
});

module.exports = Vehiculo;

