const express = require('express');
const cors = require('cors');
const sqlite3 = require('sqlite3').verbose();
const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const app = express();
const PORT = 3001;
// Cnx a MongoDB
mongoose.connect('mongodb://localhost:27017/location-voitures', {
    useNewUrlParser: true,
    useUnifiedTopology: true
}).then(() => {
    console.log('✅ Connecté à MongoDB');
}).catch((err) => {
    console.error('❌ Erreur de connexion MongoDB:', err);
});
// Middleware
app.use(cors());
app.use(express.json());
// Modèles MongoDB
const userSchema = new mongoose.Schema({
    // Email devient optionnel; unique si défini
    email: { type: String, required: true, unique: true, sparse: true },
    // "nom" sert d'identifiant (username) et doit être unique
    nom: { type: String, required: true, unique: true },
    password: { type: String, required: true },
    prenom: { type: String, required: false },
    telephone: String,
    adresse: String,
    role: { type: String, default: 'client' }
});
// mdl reservation
const reservationSchema = new mongoose.Schema({
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true }, // client principal (compatibilité)
    clientId: { type: mongoose.Schema.Types.ObjectId, ref: 'User' }, // alias demandé
    vehiculeId: { type: mongoose.Schema.Types.ObjectId, ref: 'Vehicule', required: true }, // compatibilité
    voitureId: { type: mongoose.Schema.Types.ObjectId, ref: 'Vehicule' }, // alias demandé
    dateDebut: { type: Date, required: true },
    dateFin: { type: Date, required: true },
    dateRetourReel: { type: Date }, // nouveau champ
    prixTotal: { type: Number, required: true },
    statut: { type: String, default: 'en_attente' },
    reduction: { type: Number, default: 0 },
    remise: { type: Number, default: 0 } // nouveau champ
});
const User = mongoose.model('User', userSchema);
const Reservation = mongoose.model('Reservation', reservationSchema);
// Schéma des véhicules
const vehiculeSchema = new mongoose.Schema({
    nom: { type: String, required: true },
    description: { type: String, default: '' },
    prix: { type: Number, required: true },
    image: { type: String, default: '' }
});
const Vehicule = mongoose.model('Vehicule', vehiculeSchema);
// Admin Schema
const adminSchema = new mongoose.Schema({
    nom: { type: String, required: true, unique: true },
    password: { type: String, required: true },
    email: { type: String, required: false, unique: true, sparse: true },
    role: { type: String, default: 'admin' }
});

const Admin = mongoose.model('Admin', adminSchema);

// Créer un admin par défaut au démarrage
async function createDefaultAdmin() {
    try {
        const existingAdmin = await Admin.findOne({ nom: 'admin' });
        if (!existingAdmin) {
            const hashedPassword = await bcrypt.hash('admin123', 10);
            const admin = new Admin({
                nom: 'admin',
                password: hashedPassword,
                email: 'admin@location.com'
            });
            await admin.save();
            console.log('✅ Admin par défaut créé: nom=admin, password=admin123');
        }
    } catch (error) {
        console.error('❌ Erreur création admin:', error);
    }
}

// Appeler la fonction au démarrage
createDefaultAdmin();

// JWT Secret
const JWT_SECRET = 'your-secret-key-change-in-production';

// Routes d'authentification ( http://localhost:3001/api/auth/register) ajt usr
app.post('/api/auth/register', async (req, res) => {
    try {
        const { nom, password, confirmPassword, email, prenom, telephone, adresse } = req.body;

        if (!nom || !password || !confirmPassword) {
            return res.status(400).json({ error: 'nom, password et confirmPassword sont requis' });
        }

        if (password !== confirmPassword) {
            return res.status(400).json({ error: 'Les mots de passe ne correspondent pas' });
        }

        // Vérifier si le nom d'utilisateur existe déjà
        const existingByNom = await User.findOne({ nom });
        if (existingByNom) {
            return res.status(400).json({ error: 'Nom d\'utilisateur déjà pris' });
        }

        // (Optionnel) Vérifier email si fourni
        if (email) {
            const existingByEmail = await User.findOne({ email });
            if (existingByEmail) {
                return res.status(400).json({ error: 'Email déjà utilisé' });
            }
        }

        // Hasher le mot de passe
        const hashedPassword = await bcrypt.hash(password, 10);

        // Créer l'utilisateur
        const user = new User({
            nom,
            password: hashedPassword,
            email,
            prenom,
            telephone,
            adresse
        });
        await user.save();
        res.status(201).json({ message: 'Utilisateur créé avec succès' });
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
}); 
// pour test (  http://localhost:3001/api/auth/login)
app.post('/api/auth/login', async (req, res) => {
    try {
        const { nom, password } = req.body;

        if (!nom || !password) {
            return res.status(400).json({ error: 'nom et password sont requis' });
        }

        // Trouver l'utilisateur par nom (username)
        const user = await User.findOne({ nom });
        if (!user) {
            return res.status(400).json({ error: 'Nom ou mot de passe incorrect' });
        }

        // Vérifier le mot de passe
        const isValidPassword = await bcrypt.compare(password, user.password);
        if (!isValidPassword) {
            return res.status(400).json({ error: 'Nom ou mot de passe incorrect' });
        }

        // Générer le token JWT
        const token = jwt.sign(
            { userId: user._id, nom: user.nom, role: user.role },
            JWT_SECRET,
            { expiresIn: '24h' }
        );

        res.json({
            token,
            user: {
                id: user._id,
                nom: user.nom,
                email: user.email,
                prenom: user.prenom,
                role: user.role
            }
        });
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

// Routes d'authentification admin // pour test  http://localhost:3001/api/auth/admin/login)
app.post('/api/auth/admin/login', async (req, res) => {
    try {
        const { nom, password } = req.body;

        if (!nom || !password) {
            return res.status(400).json({ error: 'nom et password sont requis' });
        }

        // Trouver l'admin par nom
        const admin = await Admin.findOne({ nom });
        if (!admin) {
            return res.status(400).json({ error: 'Nom ou mot de passe incorrect' });
        }

        // Vérifier le mot de passe
        const isValidPassword = await bcrypt.compare(password, admin.password);
        if (!isValidPassword) {
            return res.status(400).json({ error: 'Nom ou mot de passe incorrect' });
        }

        // Générer le token JWT pour admin
        const token = jwt.sign(
            { adminId: admin._id, nom: admin.nom, role: 'admin' },
            JWT_SECRET,
            { expiresIn: '24h' }
        );

        res.json({
            token,
            admin: {
                id: admin._id,
                nom: admin.nom,
                email: admin.email,
                role: admin.role
            }
        });
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

// Middleware d'authentification
const authenticateToken = (req, res, next) => {
    const authHeader = req.headers['authorization'];
    const token = authHeader && authHeader.split(' ')[1];

    if (!token) {
        return res.status(401).json({ error: 'Token d\'accès requis' });
    }

    jwt.verify(token, JWT_SECRET, (err, user) => {
        if (err) {
            return res.status(403).json({ error: 'Token invalide' });
        }
        req.user = user;
        next();
    });
};

// Middleware d'authentification admin
const authenticateAdmin = (req, res, next) => {
    const authHeader = req.headers['authorization'];
    const token = authHeader && authHeader.split(' ')[1];

    if (!token) {
        return res.status(401).json({ error: 'Token d\'accès requis' });
    }

    jwt.verify(token, JWT_SECRET, (err, decoded) => {
        if (err || decoded.role !== 'admin') {
            return res.status(403).json({ error: 'Accès admin requis' });
        }
        req.admin = decoded;
        next();
    });
};

// Routes des véhicules // pour affiche touut les voitures // http://localhost:3001/api/voitures
app.get('/api/voitures', async (req, res) => {
    try {
        const vehicules = await Vehicule.find();
        if (vehicules && vehicules.length > 0) {
            // Mapper pour compat avec front (id attendu)
            return res.json(vehicules.map(v => ({
                id: v._id,
                nom: v.nom,
                prix: v.prix,
                description: v.description,
                image: v.image,
               
            })));
        }

       
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});


// CRUD des véhicules (admin) 
app.get('/api/admin/vehicules', authenticateAdmin, async (req, res) => {
    try {
        const vehicules = await Vehicule.find();
        res.json(vehicules);
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

app.post('/api/admin/vehicules', authenticateAdmin, async (req, res) => {
    try {
        const { nom, description, prix, image } = req.body;
        if (!nom || typeof prix !== 'number') {
            return res.status(400).json({ error: 'nom et prix sont requis' });
        }
        const vehicule = new Vehicule({ nom, description, prix, image });
        await vehicule.save();
        res.status(201).json(vehicule);
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

app.put('/api/admin/vehicules/:id', authenticateAdmin, async (req, res) => {
    try {
        const { nom, description, prix, image } = req.body;
        const updated = await Vehicule.findByIdAndUpdate(
            req.params.id,
            { nom, description, prix, image },
            { new: true }
        );
        if (!updated) {
            return res.status(404).json({ error: 'Véhicule non trouvé' });
        }
        res.json(updated);
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

app.delete('/api/admin/vehicules/:id', authenticateAdmin, async (req, res) => {
    try {
        const deleted = await Vehicule.findByIdAndDelete(req.params.id);
        if (!deleted) {
            return res.status(404).json({ error: 'Véhicule non trouvé' });
        }
        res.json({ message: 'Véhicule supprimé' });
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

// Routes admin protégées
app.get('/api/admin/users', authenticateAdmin, async (req, res) => {
    try {
        const users = await User.find({}, { password: 0 });
        res.json(users);
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

app.put('/api/admin/users/:id', authenticateAdmin, async (req, res) => {
    try {
        const { nom, email, prenom, telephone, adresse, role } = req.body;
        const updateData = {};
        if (nom) updateData.nom = nom;
        if (email !== undefined) updateData.email = email;
        if (prenom !== undefined) updateData.prenom = prenom;
        if (telephone !== undefined) updateData.telephone = telephone;
        if (adresse !== undefined) updateData.adresse = adresse;
        if (role) updateData.role = role;
        const user = await User.findByIdAndUpdate(
            req.params.id,
            updateData,
            { new: true, select: '-password' }
        );
        if (!user) {
            return res.status(404).json({ error: 'Utilisateur non trouvé' });
        }
        res.json({ message: 'Utilisateur mis à jour', user });
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

app.delete('/api/admin/users/:id', authenticateAdmin, async (req, res) => {
    try {
        const user = await User.findByIdAndDelete(req.params.id);
        
        if (!user) {
            return res.status(404).json({ error: 'Utilisateur non trouvé' });
        }
        
        // Supprimer aussi les réservations de cet utilisateur
        await Reservation.deleteMany({ userId: req.params.id });
        
        res.json({ message: 'Utilisateur supprimé avec ses réservations' });
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

// Route pour créer une réservation (utilisateur connecté)
app.post('/api/reservations', authenticateToken, async (req, res) => {
    try {
        const { vehiculeId, dateDebut, dateFin } = req.body;
        const userId = req.user.userId;

        if (!vehiculeId || !dateDebut || !dateFin) {
            return res.status(400).json({ error: 'vehiculeId, dateDebut et dateFin sont requis' });
        }

        // Vérifier que le véhicule existe
        const vehicule = await Vehicule.findById(vehiculeId);
        if (!vehicule) {
            return res.status(404).json({ error: 'Véhicule non trouvé' });
        }

        // Vérifier que les dates sont valides
        const debut = new Date(dateDebut);
        const fin = new Date(dateFin);
        if (debut >= fin) {
            return res.status(400).json({ error: 'La date de fin doit être après la date de début' });
        }

        // Calculer le nombre de jours
        const jours = Math.ceil((fin - debut) / (1000 * 60 * 60 * 24));
        
        // Calculer le prix total
        const prixTotal = vehicule.prix * jours;

        // Créer la réservation
        const reservation = new Reservation({
            userId,
            clientId: userId,
            vehiculeId,
            voitureId: vehiculeId,
            dateDebut: debut,
            dateFin: fin,
            prixTotal,
            statut: 'en_attente'
        });

        await reservation.save();
        
        // Populate pour retourner les détails
        await reservation.populate('userId', 'nom email');
        await reservation.populate('vehiculeId', 'nom prix');

        res.status(201).json({ message: 'Réservation créée avec succès', reservation });
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

app.get('/api/admin/reservations', authenticateAdmin, async (req, res) => {
    try {
        const reservations = await Reservation.find()
            .populate('userId', 'nom email')
            .populate('vehiculeId', 'nom prix');
        res.json(reservations);
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

app.put('/api/admin/reservations/:id', authenticateAdmin, async (req, res) => {
    try {
        const { statut } = req.body;
        const reservation = await Reservation.findByIdAndUpdate(
            req.params.id,
            { statut },
            { new: true }
        ).populate('userId', 'nom email');
        
        if (!reservation) {
            return res.status(404).json({ error: 'Réservation non trouvée' });
        }
        
        res.json({ message: 'Statut mis à jour', reservation });
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

// Route de test
app.get('/api/test', (req, res) => {
    res.json({ message: 'API fonctionne correctement', timestamp: new Date() });
});

// Gestion des erreurs
app.use((err, req, res, next) => {
    console.error(err.stack);
    res.status(500).json({ error: 'Erreur interne du serveur' });
});

// Démarrage du serveur
app.listen(PORT, () => {
    console.log(`🚀 Serveur backend démarré sur le port ${PORT}`);
    console.log(`📡 API disponible sur http://localhost:${PORT}`);
    console.log(`🔗 Test API: http://localhost:${PORT}/api/test`);
});